import asyncio
import json
from fastapi.responses import StreamingResponse
import concurrent.futures

import os
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
CACHE_DIR = os.environ.get("HAPPYGEN_CACHE_DIR") or None
import re
import subprocess
import torch
if torch.cuda.is_available():
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    torch.backends.cudnn.benchmark = True
from diffusers import StableDiffusionXLPipeline, StableDiffusionXLImg2ImgPipeline, StableDiffusionXLInpaintPipeline, EulerAncestralDiscreteScheduler
import io, base64, time, json, threading, nest_asyncio, uuid
import numpy as np
import PIL.Image
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Union
import uvicorn
import requests
import gc
import sys
import torchvision.transforms.functional as TF

# Monkey patch for BasicSR PyTorch >= 2.1 bug
if 'torchvision.transforms.functional_tensor' not in sys.modules:
    sys.modules['torchvision.transforms.functional_tensor'] = TF

def run_cmd(cmd):
    print(f"Running: {cmd}")
    os.system(cmd)

# Dependencies installed in Cell 1 (no redundant re-installs)
run_cmd("wget -q -c https://huggingface.co/Bingsu/adetailer/resolve/main/face_yolov8n.pt -O /content/Models/yolov8n-face.pt")

# Cell 2: Download Models & SDXL Lightning Accelerator
os.makedirs("/content/Models", exist_ok=True)
os.makedirs("/content/LoRAs", exist_ok=True)

BASE_MODEL_PATH = "/content/Models/crucibleRINGPonyxl_v28.safetensors"
LIGHTNING_PATH = "/content/LoRAs/sdxl_lightning_4step_lora.safetensors"

CIVITAI_API_KEY = None

def civitai_download_url(model_version_id):
    base_url = f"https://civitai.com/api/download/models/{model_version_id}"
    if CIVITAI_API_KEY:
        return f"{base_url}?token={CIVITAI_API_KEY}"
    return base_url

if os.path.exists(BASE_MODEL_PATH) and os.path.getsize(BASE_MODEL_PATH) < 1024 * 1024:
    os.remove(BASE_MODEL_PATH)

if not os.path.exists(BASE_MODEL_PATH):
    pass

if not os.path.exists(LIGHTNING_PATH):
    run_cmd(f'wget -c "https://huggingface.co/ByteDance/SDXL-Lightning/resolve/main/sdxl_lightning_4step_lora.safetensors" -O {LIGHTNING_PATH}')

# Cell 3: Load Model into 16GB Cloud VRAM
CURRENT_BASE_MODEL_FILE = None
global pipe, pipe_img2img, pipe_inpaint
pipe = pipe_img2img = pipe_inpaint = None
# Cell 4: Launch FastAPI Server
nest_asyncio.apply()
app = FastAPI()

shared_interrupt_flag = False

@app.post("/sdapi/v1/interrupt")
def interrupt():
    global shared_interrupt_flag
    shared_interrupt_flag = True
    return {"success": True}

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

_clip_model = _clip_preprocess = _upscaler = _face_restorer = None

tasks = {}
generation_lock = threading.Lock()
_EXECUTOR = concurrent.futures.ThreadPoolExecutor(max_workers=4)

_JOBS = {}
_JOBS_LOCK = threading.Lock()
_JOB_CTX = threading.local()

def _set_job_progress(message: str):
    jid = getattr(_JOB_CTX, "job_id", None)
    if not jid:
        return
    with _JOBS_LOCK:
        job = _JOBS.get(jid)
        if job and job.get("status") == "running":
            job["progress"] = str(message)
            job["updated_at"] = time.time()

def _make_step_progress_cb(total_steps, label="Generating", step_state=None):
    def _cb(_pipe, step, _timestep, cb_kwargs):
        if step_state is not None:
            step_state["step"] = int(step) + 1
        if globals().get("shared_interrupt_flag"):
            try:
                _pipe._interrupt = True
            except Exception:
                pass
        _set_job_progress(f"{label} step {step + 1}/{total_steps}...")
        return cb_kwargs
    return _cb

def _attach_step_callback_if_supported(target_pipe, kwargs, total_steps, label="Generating", step_state=None):
    try:
        import inspect as _insp
        if "callback_on_step_end" in _insp.signature(target_pipe.__call__).parameters:
            kwargs["callback_on_step_end"] = _make_step_progress_cb(total_steps, label=label, step_state=step_state)
    except Exception:
        pass

def _prune_old_jobs():
    now = time.time()
    with _JOBS_LOCK:
        stale = [
            jid for jid, info in _JOBS.items()
            if info.get("status") != "running" and (now - info.get("updated_at", now)) > 120
        ]
        for jid in stale:
            _JOBS.pop(jid, None)
        done_ids = [jid for jid, info in _JOBS.items() if info.get("status") != "running"]
        if len(done_ids) > 8:
            done_ids.sort(key=lambda j: _JOBS[j].get("updated_at", 0))
            for jid in done_ids[:-8]:
                _JOBS.pop(jid, None)
def _load_clip():
    global _clip_model, _clip_preprocess
    if _clip_model is not None: return
    from transformers import BlipProcessor, BlipForConditionalGeneration
    _clip_preprocess = BlipProcessor.from_pretrained('Salesforce/blip-image-captioning-large')
    _clip_model = BlipForConditionalGeneration.from_pretrained('Salesforce/blip-image-captioning-large').to("cuda", torch.float16)

def _unload_clip():
    global _clip_model, _clip_preprocess
    if _clip_model is not None:
        _clip_model = _clip_model.to("cpu")
        del _clip_model, _clip_preprocess
        _clip_model = _clip_preprocess = None
        gc.collect()
        torch.cuda.empty_cache()

_upscaler_name = None

UPSCALER_CATALOG = {
    "R-ESRGAN 4x+": ("RealESRGAN_x4plus.pth", "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth", 23, False),
    "R-ESRGAN 4x+ Anime6B": ("RealESRGAN_x4plus_anime_6B.pth", "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth", 6, False),
    "4x-UltraSharp": ("4x-UltraSharp.pth", "https://huggingface.co/Kim2091/UltraSharp/resolve/main/4x-UltraSharp.pth", 23, True),
    "4x_foolhardy_Remacri": ("4x_foolhardy_Remacri.pth", "https://huggingface.co/FacehugmanIII/4x_foolhardy_Remacri/resolve/main/4x_foolhardy_Remacri.pth", 23, True),
}

def _convert_old_esrgan_state_dict(src_path, dst_path):
    if os.path.exists(dst_path) and os.path.getsize(dst_path) > 1024 * 1024:
        return dst_path
    ckpt = torch.load(src_path, map_location="cpu")
    sd = ckpt["params_ema"] if isinstance(ckpt, dict) and "params_ema" in ckpt else (ckpt["params"] if isinstance(ckpt, dict) and "params" in ckpt else ckpt)
    if "conv_first.weight" in sd:
        return src_path
    new_sd = {}
    for k, v in sd.items():
        if k.startswith("model.0."):
            nk = k.replace("model.0.", "conv_first.")
        elif k.startswith("model.1.sub.23."):
            nk = k.replace("model.1.sub.23.", "conv_body.")
        elif k.startswith("model.1.sub."):
            # model.1.sub.<block>.RDB<1-3>.conv<1-5>.0.<weight|bias> -> body.<block>.rdb<1-3>.conv<1-5>.<weight|bias>
            parts = k.split("."); nk = f"body.{parts[3]}.{parts[4].lower()}.{parts[5]}.{parts[7]}" if len(parts) == 8 and parts[4].startswith("RDB") else k
        elif k.startswith("model.3."):
            nk = k.replace("model.3.", "conv_up1.")
        elif k.startswith("model.6."):
            nk = k.replace("model.6.", "conv_up2.")
        elif k.startswith("model.8."):
            nk = k.replace("model.8.", "conv_hr.")
        elif k.startswith("model.10."):
            nk = k.replace("model.10.", "conv_last.")
        else:
            nk = k
        new_sd[nk] = v
    torch.save({"params_ema": new_sd}, dst_path)
    return dst_path

def _load_upscaler(upscaler_name="R-ESRGAN 4x+"):
    global _upscaler, _upscaler_name
    target = upscaler_name if upscaler_name in UPSCALER_CATALOG else "R-ESRGAN 4x+"
    if _upscaler is not None and _upscaler_name == target:
        return
    if _upscaler is not None:
        _unload_upscaler()
    from realesrgan import RealESRGANer
    from basicsr.archs.rrdbnet_arch import RRDBNet
    fname, url, num_blocks, is_legacy = UPSCALER_CATALOG[target]
    model_path = f"/content/Models/{fname}"
    if not os.path.exists(model_path) or os.path.getsize(model_path) < 1024 * 1024:
        run_cmd(f'wget -q -c "{url}" -O "{model_path}"')
    load_path = model_path
    if is_legacy:
        load_path = _convert_old_esrgan_state_dict(model_path, model_path.replace(".pth", "_basicsr.pth"))
    rrdb_model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=num_blocks, num_grow_ch=32, scale=4)
    _upscaler = RealESRGANer(scale=4, model_path=load_path, model=rrdb_model, tile=256, tile_pad=10, pre_pad=0, half=True, gpu_id=0)
    _upscaler_name = target

def _unload_upscaler():
    global _upscaler, _upscaler_name
    if _upscaler is not None:
        del _upscaler
        _upscaler = None
        _upscaler_name = None
        gc.collect()
        torch.cuda.empty_cache()

def _load_face_restorer():
    global _face_restorer
    if _face_restorer is not None: return
    from gfpgan import GFPGANer
    model_path = "/content/Models/GFPGANv1.4.pth"
    if not os.path.exists(model_path):
        run_cmd(f'wget -q -c "https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth" -O {model_path}')
    _face_restorer = GFPGANer(model_path=model_path, upscale=1, arch='clean', channel_multiplier=2, bg_upsampler=None)

def _unload_face_restorer():
    global _face_restorer
    if _face_restorer is not None:
        del _face_restorer
        _face_restorer = None
        gc.collect()
        torch.cuda.empty_cache()

_SERVER_IMG_CACHE_DIR = "/tmp/happygen_img_cache"

def _cache_server_image(pil_image):
    try:
        os.makedirs(_SERVER_IMG_CACHE_DIR, exist_ok=True)
        img_id = uuid.uuid4().hex[:24]
        out_path = os.path.join(_SERVER_IMG_CACHE_DIR, f"{img_id}.png")
        pil_image.save(out_path, format="PNG")
        files = sorted(
            (os.path.join(_SERVER_IMG_CACHE_DIR, f) for f in os.listdir(_SERVER_IMG_CACHE_DIR) if f.endswith(".png")),
            key=lambda p: os.path.getmtime(p),
            reverse=True,
        )
        for stale in files[12:]:
            try:
                os.remove(stale)
            except Exception:
                pass
        return img_id
    except Exception:
        return None

def _decode_base64_image(b64_string):
    if isinstance(b64_string, str) and b64_string.startswith("server_img:"):
        img_id = b64_string.split(":", 1)[1].strip()
        if not (16 <= len(img_id) <= 32 and all(c in "0123456789abcdef" for c in img_id)):
            raise ValueError("Invalid server image reference.")
        cached_path = os.path.join(_SERVER_IMG_CACHE_DIR, f"{img_id}.png")
        if not os.path.exists(cached_path):
            raise FileNotFoundError("Cached server image expired; please retry with direct upload.")
        return PIL.Image.open(cached_path).convert("RGB")
    if "," in b64_string:
        b64_string = b64_string.split(",", 1)[1]
    return PIL.Image.open(io.BytesIO(base64.b64decode(b64_string))).convert("RGB")

def _encode_image_to_base64(pil_image):
    buffered = io.BytesIO()
    pil_image.save(buffered, format="PNG")
    return base64.b64encode(buffered.getvalue()).decode("utf-8")

class Txt2ImgRequest(BaseModel):
    sampler: Optional[str] = "Default"
    schedule: Optional[str] = "Automatic"
    prompt: str
    negative_prompt: Optional[str] = "score_4, score_5, score_6, bad hands, blurry, low quality"
    steps: Optional[int] = 20
    cfg_scale: Optional[float] = 6.5
    width: Optional[int] = 832
    height: Optional[int] = 1216
    seed: Optional[int] = -1
    base_model: Optional[Union[dict, str]] = "crucibleRINGPonyxl_v28.safetensors"
    loras: Optional[List[Union[dict, str]]] = []
    civitai_api_key: Optional[str] = ""
    hf_token: Optional[str] = ""
    controlnet: Optional[dict] = None
    regions: Optional[List[dict]] = None
    regional_base_ratio: Optional[float] = 0.25

class ControlNetPreprocessRequest(BaseModel):
    image: str
    mode: Optional[str] = "canny"
    width: Optional[int] = 1024
    height: Optional[int] = 1024
    low_threshold: Optional[int] = 100
    high_threshold: Optional[int] = 200

class Img2ImgRequest(BaseModel):
    sampler: Optional[str] = "Default"
    schedule: Optional[str] = "Automatic"
    prompt: str
    negative_prompt: Optional[str] = "score_4, score_5, score_6, bad hands, blurry, low quality"
    init_images: List[str]
    denoising_strength: Optional[float] = 0.5
    steps: Optional[int] = 20
    cfg_scale: Optional[float] = 6.5
    width: Optional[int] = 832
    height: Optional[int] = 1216
    seed: Optional[int] = -1
    mask: Optional[str] = None
    base_model: Optional[Union[dict, str]] = None
    loras: Optional[List[Union[dict, str]]] = []
    civitai_api_key: Optional[str] = ""
    hf_token: Optional[str] = ""
    controlnet: Optional[dict] = None
    regions: Optional[List[dict]] = None
    regional_base_ratio: Optional[float] = 0.25

class InterrogateRequest(BaseModel):
    image: str
    model: Optional[str] = "clip"

class UpscaleRequest(BaseModel):
    image: str
    upscaling_resize: Optional[float] = 2.0
    upscaler_name: Optional[str] = "R-ESRGAN 4x+"
    skip_image_return: Optional[bool] = False

class FaceFixRequest(BaseModel):
    image: str
    prompt: Optional[str] = ""
    engine: Optional[str] = "GFPGAN"
    detector: Optional[str] = "face_anime"
    fidelity: Optional[float] = 0.7
    denoising_strength: Optional[float] = 0.4
    base_model: Optional[Union[dict, str]] = None
    civitai_api_key: Optional[str] = ""
    hf_token: Optional[str] = ""
    regions: Optional[List[dict]] = None

def download_civitai_model(download_url, dest_path, api_key):
    if os.path.exists(dest_path): return True
    active_key = api_key if api_key else CIVITAI_API_KEY
    headers = {}
    if active_key and "civitai.com" in str(download_url).lower():
        headers["Authorization"] = f"Bearer {active_key}"
    try:
        response = requests.get(download_url, headers=headers, stream=True)
        if response.status_code == 200:
            with open(dest_path, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    f.write(chunk)
            if os.path.getsize(dest_path) < 1024 * 1024:
                os.remove(dest_path)
                return False
            return True
        return False
    except Exception as e:
        if os.path.exists(dest_path):
            try: os.remove(dest_path)
            except: pass
        return False

@app.get("/")
def health():
    return {"status": "online", "gpu": torch.cuda.get_device_name(0), "base_model": CURRENT_BASE_MODEL_FILE}

_controlnet_union_sdxl = None
_controlnet_tile_sdxl = None
_controlnet_sd15 = None
_controlnet_sd15_mode = None

def _unload_controlnets():
    global _controlnet_union_sdxl, _controlnet_tile_sdxl, _controlnet_sd15, _controlnet_sd15_mode
    for _name in ("_controlnet_union_sdxl", "_controlnet_tile_sdxl", "_controlnet_sd15"):
        if globals().get(_name) is not None:
            try: del globals()[_name]
            except: pass
            globals()[_name] = None
    _controlnet_sd15_mode = None

# ==============================================================================
# Multi-Character Studio — Regional Cross-Attention Coupling (SDXL / SD 1.5)
# ==============================================================================
class _RegionalAttnProcessor2_0:
    def __init__(self, region_embeds, grid_masks, self_diff_masks=None, base_ratio=0.25, step_state=None, isolate_self_attn=True):
        self.region_embeds = region_embeds
        self.grid_masks = grid_masks
        self.self_diff_masks = self_diff_masks or {}
        self.base_ratio = max(0.0, min(0.85, float(base_ratio)))
        self.step_state = step_state if step_state is not None else {"step": 0, "total_steps": 20}
        self.isolate_self_attn = bool(isolate_self_attn) and len(region_embeds) >= 2

    def _get_self_attn_penalty(self):
        if not self.isolate_self_attn:
            return 0.0
        total = max(1, int(self.step_state.get("total_steps", 20)))
        step = int(self.step_state.get("step", 0))
        progress = float(step) / float(total)
        # Strong separation during layout steps (0-40%), smooth fade out (40-60%), global lighting (60-100%)
        if progress < 0.40:
            return -4.5
        if progress < 0.60:
            return -4.5 * (1.0 - (progress - 0.40) / 0.20)
        return 0.0

    def _run_sdpa(self, attn, query, encoder_states, heads, head_dim, attention_mask=None):
        if attn.norm_cross:
            encoder_states = attn.norm_encoder_hidden_states(encoder_states)
        key = attn.to_k(encoder_states)
        value = attn.to_v(encoder_states)
        bsz = query.shape[0]
        key = key.view(bsz, -1, heads, head_dim).transpose(1, 2)
        value = value.view(bsz, -1, heads, head_dim).transpose(1, 2)
        if attn.norm_k is not None:
            key = attn.norm_k(key)
        return torch.nn.functional.scaled_dot_product_attention(
            query, key, value, attn_mask=attention_mask, dropout_p=0.0, is_causal=False
        )

    def __call__(self, attn, hidden_states, encoder_hidden_states=None, attention_mask=None, temb=None, *args, **kwargs):
        residual = hidden_states
        if attn.spatial_norm is not None:
            hidden_states = attn.spatial_norm(hidden_states, temb)

        input_ndim = hidden_states.ndim
        if input_ndim == 4:
            batch_size, channel, height, width = hidden_states.shape
            hidden_states = hidden_states.view(batch_size, channel, height * width).transpose(1, 2)

        batch_size, sequence_length, _ = (
            hidden_states.shape if encoder_hidden_states is None else encoder_hidden_states.shape
        )
        q_seq_len = hidden_states.shape[1]

        if attention_mask is not None:
            attention_mask = attn.prepare_attention_mask(attention_mask, sequence_length, batch_size)
            attention_mask = attention_mask.view(batch_size, attn.heads, -1, attention_mask.shape[-1])

        if attn.group_norm is not None:
            hidden_states = attn.group_norm(hidden_states.transpose(1, 2)).transpose(1, 2)

        query = attn.to_q(hidden_states)
        inner_dim = query.shape[-1]
        head_dim = inner_dim // attn.heads
        query = query.view(batch_size, -1, attn.heads, head_dim).transpose(1, 2)
        if attn.norm_q is not None:
            query = attn.norm_q(query)

        is_cross = encoder_hidden_states is not None
        if not is_cross:
            key = attn.to_k(hidden_states)
            value = attn.to_v(hidden_states)
            key = key.view(batch_size, -1, attn.heads, head_dim).transpose(1, 2)
            value = value.view(batch_size, -1, attn.heads, head_dim).transpose(1, 2)
            if attn.norm_k is not None:
                key = attn.norm_k(key)

            penalty = self._get_self_attn_penalty() if (attention_mask is None and q_seq_len in self.self_diff_masks) else 0.0
            if penalty < -0.05:
                self_bias = self.self_diff_masks[q_seq_len].to(dtype=query.dtype) * penalty
                if batch_size == 2:
                    out_uncond = torch.nn.functional.scaled_dot_product_attention(
                        query[0:1], key[0:1], value[0:1], attn_mask=None, dropout_p=0.0, is_causal=False
                    )
                    out_cond = torch.nn.functional.scaled_dot_product_attention(
                        query[1:2], key[1:2], value[1:2], attn_mask=self_bias, dropout_p=0.0, is_causal=False
                    )
                    hidden_states = torch.cat([out_uncond, out_cond], dim=0)
                else:
                    hidden_states = torch.nn.functional.scaled_dot_product_attention(
                        query, key, value, attn_mask=self_bias, dropout_p=0.0, is_causal=False
                    )
            else:
                hidden_states = torch.nn.functional.scaled_dot_product_attention(
                    query, key, value, attn_mask=attention_mask, dropout_p=0.0, is_causal=False
                )
        elif (not self.region_embeds) or (q_seq_len not in self.grid_masks):
            key = attn.to_k(encoder_hidden_states)
            value = attn.to_v(encoder_hidden_states)
            key = key.view(batch_size, -1, attn.heads, head_dim).transpose(1, 2)
            value = value.view(batch_size, -1, attn.heads, head_dim).transpose(1, 2)
            if attn.norm_k is not None:
                key = attn.norm_k(key)
            hidden_states = torch.nn.functional.scaled_dot_product_attention(
                query, key, value, attn_mask=attention_mask, dropout_p=0.0, is_causal=False
            )
        else:
            masks_list, cov_mask = self.grid_masks[q_seq_len]
            if batch_size == 2:
                out_uncond = self._run_sdpa(attn, query[0:1], encoder_hidden_states[0:1], attn.heads, head_dim)
                q_cond = query[1:2]
                out_base = self._run_sdpa(attn, q_cond, encoder_hidden_states[1:2], attn.heads, head_dim)
                out_reg = torch.zeros_like(out_base)
                for r_emb, r_mask in zip(self.region_embeds, masks_list):
                    out_reg = out_reg + self._run_sdpa(attn, q_cond, r_emb, attn.heads, head_dim) * r_mask
                blend = cov_mask * (1.0 - self.base_ratio)
                out_cond = out_base * (1.0 - blend) + out_reg * blend
                hidden_states = torch.cat([out_uncond, out_cond], dim=0)
            else:
                out_base = self._run_sdpa(attn, query, encoder_hidden_states, attn.heads, head_dim)
                out_reg = torch.zeros_like(out_base)
                for r_emb, r_mask in zip(self.region_embeds, masks_list):
                    r_emb_b = r_emb.expand(batch_size, -1, -1) if r_emb.shape[0] != batch_size else r_emb
                    out_reg = out_reg + self._run_sdpa(attn, query, r_emb_b, attn.heads, head_dim) * r_mask
                blend = cov_mask * (1.0 - self.base_ratio)
                hidden_states = out_base * (1.0 - blend) + out_reg * blend

        hidden_states = hidden_states.transpose(1, 2).reshape(batch_size, -1, attn.heads * head_dim)
        hidden_states = hidden_states.to(query.dtype)

        hidden_states = attn.to_out[0](hidden_states)
        hidden_states = attn.to_out[1](hidden_states)

        if input_ndim == 4:
            hidden_states = hidden_states.transpose(-1, -2).reshape(batch_size, channel, height, width)

        if attn.residual_connection:
            hidden_states = hidden_states + residual

        hidden_states = hidden_states / attn.rescale_output_factor
        return hidden_states

def _build_regional_grid_masks(regions, width, height, device, dtype):
    import math
    lat_h = max(1, int(height) // 8)
    lat_w = max(1, int(width) // 8)
    grid_masks = {}
    self_diff_masks = {}

    for scale in (1, 2, 4, 8):
        gh = max(1, math.ceil(lat_h / scale))
        gw = max(1, math.ceil(lat_w / scale))
        seq_len = gh * gw
        if seq_len in grid_masks:
            continue

        xs = (torch.arange(gw, device=device, dtype=torch.float32) + 0.5) / float(gw)
        ys = (torch.arange(gh, device=device, dtype=torch.float32) + 0.5) / float(gh)

        raw_masks = []
        for r in regions:
            rx = max(0.0, min(1.0, float(r.get("x", 0.0))))
            ry = max(0.0, min(1.0, float(r.get("y", 0.0))))
            rw = max(0.05, min(1.0 - rx, float(r.get("w", 1.0))))
            rh = max(0.05, min(1.0 - ry, float(r.get("h", 1.0))))
            weight = max(0.1, min(2.0, float(r.get("weight", 1.0))))
            feather = max(0.015, min(0.35, float(r.get("feather", 0.06))))
            # Scale feather proportionally to zone size so narrow 4-6 character columns stay crisp without bleeding
            fx = max(0.015, min(feather, rw * 0.16))
            fy = max(0.015, min(feather, rh * 0.16))

            x0, x1 = rx, rx + rw
            y0, y1 = ry, ry + rh

            mx = torch.ones(gw, device=device, dtype=torch.float32)
            if x0 > 0.005:
                left_ramp = ((xs - (x0 - fx * 0.5)) / fx).clamp(0.0, 1.0)
                mx = mx * (0.5 - 0.5 * torch.cos(left_ramp * math.pi))
            if x1 < 0.995:
                right_ramp = (((x1 + fx * 0.5) - xs) / fx).clamp(0.0, 1.0)
                mx = mx * (0.5 - 0.5 * torch.cos(right_ramp * math.pi))

            my = torch.ones(gh, device=device, dtype=torch.float32)
            if y0 > 0.005:
                top_ramp = ((ys - (y0 - fy * 0.5)) / fy).clamp(0.0, 1.0)
                my = my * (0.5 - 0.5 * torch.cos(top_ramp * math.pi))
            if y1 < 0.995:
                bot_ramp = (((y1 + fy * 0.5) - ys) / fy).clamp(0.0, 1.0)
                my = my * (0.5 - 0.5 * torch.cos(bot_ramp * math.pi))

            m2d = (my[:, None] * mx[None, :]) * weight
            raw_masks.append(m2d.reshape(1, 1, seq_len, 1))

        total = torch.zeros((1, 1, seq_len, 1), device=device, dtype=torch.float32)
        for m in raw_masks:
            total = total + m

        cov_mask = total.clamp(0.0, 1.0).to(dtype=dtype)
        safe_denom = total.clamp(min=1e-6)
        norm_masks = [
            torch.where(total > 1e-6, m / safe_denom, torch.zeros_like(m)).to(dtype=dtype)
            for m in raw_masks
        ]
        grid_masks[seq_len] = (norm_masks, cov_mask)

        # Build pairwise different-character mask for early self-attention separation (low VRAM: capped at seq_len <= 4608)
        if len(raw_masks) >= 2 and seq_len <= 4608:
            stacked = torch.cat([m.reshape(1, seq_len) for m in raw_masks], dim=0)  # [N, seq_len]
            max_vals, dom_idx = stacked.max(dim=0)
            dom_idx = torch.where(max_vals >= 0.25, dom_idx, torch.full_like(dom_idx, -1))
            valid_tok = dom_idx >= 0
            diff = (dom_idx[:, None] != dom_idx[None, :]) & valid_tok[:, None] & valid_tok[None, :]
            self_diff_masks[seq_len] = diff.unsqueeze(0).unsqueeze(0)

    return grid_masks, self_diff_masks

def _encode_regional_prompt(target_pipe, text, compel_obj=None):
    unet_device = next(target_pipe.unet.parameters()).device
    unet_dtype = next(target_pipe.unet.parameters()).dtype
    if compel_obj is not None:
        res = compel_obj(text)
        emb = res[0] if isinstance(res, tuple) else res
        return emb.to(device=unet_device, dtype=unet_dtype)
    res = target_pipe.encode_prompt(
        prompt=text,
        device=unet_device,
        num_images_per_prompt=1,
        do_classifier_free_guidance=False,
    )
    emb = res[0] if isinstance(res, tuple) else res
    return emb.to(device=unet_device, dtype=unet_dtype)

def _install_regional_attention(target_pipe, regions, width, height, base_ratio=0.25, compel_obj=None, is_pony=False, warnings=None, total_steps=20, isolate_self_attn=True):
    if not regions or not isinstance(regions, list):
        return None
    valid_regions = [r for r in regions if isinstance(r, dict) and str(r.get("prompt", "")).strip()]
    if len(valid_regions) < 1:
        return None
    if target_pipe is None or not hasattr(target_pipe, "unet") or target_pipe.unet is None:
        if warnings is not None:
            warnings.append("Multi-Character Regional Prompting is supported on SDXL/Illustrious/NoobAI/Pony and SD 1.5 models; generated with standard prompt.")
        return None

    unet = target_pipe.unet
    unet_device = next(unet.parameters()).device
    unet_dtype = next(unet.parameters()).dtype

    region_embeds = []
    for r in valid_regions:
        rp = str(r.get("prompt", "")).strip()
        if is_pony and "score_" not in rp:
            rp = f"score_9, score_8_up, score_7_up, source_anime, {rp}"
        region_embeds.append(_encode_regional_prompt(target_pipe, rp, compel_obj=compel_obj))

    grid_masks, self_diff_masks = _build_regional_grid_masks(valid_regions, width, height, unet_device, unet_dtype)
    step_state = {"step": 0, "total_steps": max(1, int(total_steps or 20))}
    orig_processors = dict(unet.attn_processors)
    proc = _RegionalAttnProcessor2_0(
        region_embeds,
        grid_masks,
        self_diff_masks=self_diff_masks,
        base_ratio=base_ratio,
        step_state=step_state,
        isolate_self_attn=isolate_self_attn,
    )
    unet.set_attn_processor(proc)
    print(f"Multi-Character Regional Attention active: {len(valid_regions)} regions (base_ratio={base_ratio}, self_iso={isolate_self_attn})")
    return (unet, orig_processors, step_state)

def _restore_regional_attention(handle):
    if not handle:
        return
    try:
        unet, orig_processors = handle[0], handle[1]
        unet.set_attn_processor(orig_processors)
    except Exception:
        pass

def _preprocess_controlnet_image(pil_img, mode="canny", width=1024, height=1024, low_threshold=100, high_threshold=200):
    import numpy as np
    import cv2
    mode_l = str(mode or "canny").strip().lower()
    w = max(256, int(round(width / 8) * 8))
    h = max(256, int(round(height / 8) * 8))
    resized = pil_img.convert("RGB").resize((w, h), PIL.Image.LANCZOS)

    if mode_l == "tile":
        return resized

    if mode_l == "canny":
        arr = np.array(resized)
        edges = cv2.Canny(arr, int(low_threshold), int(high_threshold))
        edges_rgb = cv2.cvtColor(edges, cv2.COLOR_GRAY2RGB)
        return PIL.Image.fromarray(edges_rgb)

    if mode_l == "depth":
        try:
            from transformers import pipeline as hf_pipeline
            dev = 0 if torch.cuda.is_available() else -1
            depth_pipe = hf_pipeline(
                "depth-estimation",
                model="depth-anything/Depth-Anything-V2-Small-hf",
                device=dev,
            )
            depth_out = depth_pipe(resized)["depth"].convert("RGB").resize((w, h), PIL.Image.LANCZOS)
            del depth_pipe
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            return depth_out
        except Exception as e_d:
            print(f"Depth-Anything-V2 fallback to grayscale luminance map: {e_d}")
            gray = cv2.cvtColor(np.array(resized), cv2.COLOR_RGB2GRAY)
            blur = cv2.GaussianBlur(gray, (15, 15), 0)
            return PIL.Image.fromarray(cv2.cvtColor(blur, cv2.COLOR_GRAY2RGB))

    if mode_l == "openpose":
        try:
            try:
                from controlnet_aux import OpenposeDetector
            except ImportError:
                os.system("pip install -q controlnet-aux")
                from controlnet_aux import OpenposeDetector
            det = OpenposeDetector.from_pretrained("lllyasviel/ControlNet")
            if torch.cuda.is_available():
                det = det.to("cuda")
            pose_img = det(resized, hand_and_face=True, detect_resolution=min(w, h, 768), image_resolution=max(w, h))
            del det
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            return pose_img.convert("RGB").resize((w, h), PIL.Image.LANCZOS)
        except Exception as e_p:
            raise HTTPException(status_code=500, detail=f"OpenPose preprocessor failed: {e_p}")

    if mode_l == "lineart":
        try:
            try:
                from controlnet_aux import LineartAnimeDetector
            except ImportError:
                os.system("pip install -q controlnet-aux")
                from controlnet_aux import LineartAnimeDetector
            det = LineartAnimeDetector.from_pretrained("lllyasviel/Annotators")
            if torch.cuda.is_available():
                det = det.to("cuda")
            out_img = det(resized, detect_resolution=min(w, h, 768), image_resolution=max(w, h))
            del det
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            return out_img.convert("RGB").resize((w, h), PIL.Image.LANCZOS)
        except Exception as e_l:
            print(f"LineartAnimeDetector fallback to OpenCV adaptive lineart: {e_l}")
            gray = cv2.cvtColor(np.array(resized), cv2.COLOR_RGB2GRAY)
            blur = cv2.GaussianBlur(gray, (5, 5), 0)
            edges = 255 - cv2.adaptiveThreshold(blur, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 9, 5)
            return PIL.Image.fromarray(cv2.cvtColor(edges, cv2.COLOR_GRAY2RGB))

    if mode_l == "softedge":
        try:
            try:
                from controlnet_aux import PidiNetDetector
            except ImportError:
                os.system("pip install -q controlnet-aux")
                from controlnet_aux import PidiNetDetector
            det = PidiNetDetector.from_pretrained("lllyasviel/Annotators")
            if torch.cuda.is_available():
                det = det.to("cuda")
            out_img = det(resized, safe=True, detect_resolution=min(w, h, 768), image_resolution=max(w, h))
            del det
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            return out_img.convert("RGB").resize((w, h), PIL.Image.LANCZOS)
        except Exception as e_s:
            print(f"PidiNetDetector fallback to Sobel softedge: {e_s}")
            gray = cv2.cvtColor(np.array(resized), cv2.COLOR_RGB2GRAY)
            gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
            gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
            mag = np.clip(cv2.magnitude(gx, gy), 0, 255).astype(np.uint8)
            return PIL.Image.fromarray(cv2.cvtColor(mag, cv2.COLOR_GRAY2RGB))

    return resized

def _build_controlnet_pipe_and_kwargs(base_pipe, cn_cfg, width, height, warnings, is_img2img=False, fallback_image=None):
    global _controlnet_union_sdxl, _controlnet_tile_sdxl, _controlnet_sd15, _controlnet_sd15_mode
    if not isinstance(cn_cfg, dict) or not cn_cfg.get("enabled"):
        return None, {}
    if not cn_cfg.get("image") and fallback_image is None:
        return None, {}

    pipe_type = str(type(base_pipe))
    is_sdxl = "StableDiffusionXL" in pipe_type
    is_sd15 = ("StableDiffusion" in pipe_type) and not is_sdxl
    if not is_sdxl and not is_sd15:
        warnings.append("ControlNet is currently supported for SDXL/Illustrious/NoobAI/Pony and SD 1.5 models; generated without ControlNet.")
        return None, {}

    mode = str(cn_cfg.get("mode", "canny")).strip().lower()
    strength = float(cn_cfg.get("strength", 0.75))
    guidance_start = max(0.0, min(1.0, float(cn_cfg.get("guidance_start", 0.0))))
    guidance_end = max(guidance_start, min(1.0, float(cn_cfg.get("guidance_end", 1.0))))
    skip_preprocess = bool(cn_cfg.get("skip_preprocess", False))

    raw_img = _decode_base64_image(cn_cfg["image"]) if cn_cfg.get("image") else fallback_image
    w = max(256, int(round(width / 8) * 8))
    h = max(256, int(round(height / 8) * 8))
    if skip_preprocess:
        ctrl_img = raw_img.convert("RGB").resize((w, h), PIL.Image.LANCZOS)
    else:
        ctrl_img = _preprocess_controlnet_image(raw_img, mode=mode, width=w, height=h)

    cache_dir = CACHE_DIR if globals().get('CACHE_DIR') else None
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    if is_sdxl:
        if mode == "tile":
            from diffusers import ControlNetModel, StableDiffusionXLControlNetPipeline, StableDiffusionXLControlNetImg2ImgPipeline
            if _controlnet_tile_sdxl is None:
                print("Loading ControlNet Tile SDXL (xinsir/controlnet-tile-sdxl-1.0)...")
                _controlnet_tile_sdxl = ControlNetModel.from_pretrained(
                    "xinsir/controlnet-tile-sdxl-1.0",
                    torch_dtype=torch.float16,
                    use_safetensors=True,
                    cache_dir=cache_dir,
                )
            _controlnet_tile_sdxl = _controlnet_tile_sdxl.to("cuda")
            pipe_cls = StableDiffusionXLControlNetImg2ImgPipeline if is_img2img else StableDiffusionXLControlNetPipeline
            cn_pipe = pipe_cls(
                vae=base_pipe.vae,
                text_encoder=base_pipe.text_encoder,
                text_encoder_2=base_pipe.text_encoder_2,
                tokenizer=base_pipe.tokenizer,
                tokenizer_2=base_pipe.tokenizer_2,
                unet=base_pipe.unet,
                controlnet=_controlnet_tile_sdxl,
                scheduler=base_pipe.scheduler,
            )
            img_key = "control_image" if is_img2img else "image"
            return cn_pipe, {
                img_key: ctrl_img,
                "controlnet_conditioning_scale": strength,
                "control_guidance_start": guidance_start,
                "control_guidance_end": guidance_end,
            }

        from diffusers import ControlNetUnionModel, StableDiffusionXLControlNetUnionPipeline
        if is_img2img:
            from diffusers import StableDiffusionXLControlNetUnionImg2ImgPipeline
            pipe_cls = StableDiffusionXLControlNetUnionImg2ImgPipeline
        else:
            pipe_cls = StableDiffusionXLControlNetUnionPipeline
        if _controlnet_union_sdxl is None:
            print("Loading ControlNet Union SDXL (xinsir/controlnet-union-sdxl-1.0)...")
            _controlnet_union_sdxl = ControlNetUnionModel.from_pretrained(
                "xinsir/controlnet-union-sdxl-1.0",
                torch_dtype=torch.float16,
                use_safetensors=True,
                cache_dir=cache_dir,
            )
        _controlnet_union_sdxl = _controlnet_union_sdxl.to("cuda")

        UNION_MODE_MAP = {
            "openpose": 0,
            "depth": 1,
            "softedge": 2,
            "canny": 3,
            "lineart": 3,
        }
        mode_idx = UNION_MODE_MAP.get(mode, 3)
        cn_pipe = pipe_cls(
            vae=base_pipe.vae,
            text_encoder=base_pipe.text_encoder,
            text_encoder_2=base_pipe.text_encoder_2,
            tokenizer=base_pipe.tokenizer,
            tokenizer_2=base_pipe.tokenizer_2,
            unet=base_pipe.unet,
            controlnet=_controlnet_union_sdxl,
            scheduler=base_pipe.scheduler,
        )
        return cn_pipe, {
            "control_image": [ctrl_img],
            "control_mode": [mode_idx],
            "controlnet_conditioning_scale": strength,
            "control_guidance_start": guidance_start,
            "control_guidance_end": guidance_end,
        }

    # SD 1.5 ControlNet
    from diffusers import ControlNetModel, StableDiffusionControlNetPipeline, StableDiffusionControlNetImg2ImgPipeline
    SD15_CN_REPOS = {
        "openpose": "lllyasviel/sd-controlnet-openpose",
        "depth": "lllyasviel/sd-controlnet-depth",
        "softedge": "lllyasviel/sd-controlnet-hed",
        "canny": "lllyasviel/sd-controlnet-canny",
        "lineart": "lllyasviel/control_v11p_sd15s2_lineart_anime",
        "tile": "lllyasviel/control_v11f1e_sd15_tile",
    }
    repo_id = SD15_CN_REPOS.get(mode, SD15_CN_REPOS["canny"])
    if _controlnet_sd15 is None or _controlnet_sd15_mode != mode:
        if _controlnet_sd15 is not None:
            try: del _controlnet_sd15
            except: pass
            _controlnet_sd15 = None
            gc.collect()
            torch.cuda.empty_cache()
        print(f"Loading SD 1.5 ControlNet ({repo_id})...")
        _controlnet_sd15 = ControlNetModel.from_pretrained(
            repo_id,
            torch_dtype=torch.float16,
            cache_dir=cache_dir,
        )
        _controlnet_sd15_mode = mode
    _controlnet_sd15 = _controlnet_sd15.to("cuda")

    pipe_cls = StableDiffusionControlNetImg2ImgPipeline if is_img2img else StableDiffusionControlNetPipeline
    cn_pipe = pipe_cls(
        vae=base_pipe.vae,
        text_encoder=base_pipe.text_encoder,
        tokenizer=base_pipe.tokenizer,
        unet=base_pipe.unet,
        controlnet=_controlnet_sd15,
        scheduler=base_pipe.scheduler,
        safety_checker=None,
        feature_extractor=None,
        requires_safety_checker=False,
    )
    img_key = "control_image" if is_img2img else "image"
    return cn_pipe, {
        img_key: ctrl_img,
        "controlnet_conditioning_scale": strength,
        "control_guidance_start": guidance_start,
        "control_guidance_end": guidance_end,
    }

def _offload_controlnets_to_cpu():
    global _controlnet_union_sdxl, _controlnet_tile_sdxl, _controlnet_sd15
    for _cn in (_controlnet_union_sdxl, _controlnet_tile_sdxl, _controlnet_sd15):
        if _cn is not None:
            try:
                _cn.to("cpu")
            except Exception:
                pass

def _run_pipe_vram_safe(target_pipe, kwargs):
    try:
        if hasattr(target_pipe, "enable_vae_tiling"):
            target_pipe.enable_vae_tiling()
        if hasattr(target_pipe, "enable_vae_slicing"):
            target_pipe.enable_vae_slicing()
    except Exception:
        pass
    try:
        return target_pipe(**kwargs).images[0]
    except torch.cuda.OutOfMemoryError:
        print("CUDA OOM detected during generation — enabling model CPU offload + attention slicing and retrying...")
        _set_job_progress("Optimizing GPU memory & retrying...")
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        try:
            if hasattr(target_pipe, "enable_attention_slicing"):
                target_pipe.enable_attention_slicing()
            if hasattr(target_pipe, "enable_vae_tiling"):
                target_pipe.enable_vae_tiling()
            if hasattr(target_pipe, "enable_vae_slicing"):
                target_pipe.enable_vae_slicing()
            if hasattr(target_pipe, "enable_model_cpu_offload"):
                target_pipe.enable_model_cpu_offload()
        except Exception as _off_e:
            print(f"CPU offload fallback notice: {_off_e}")
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        return target_pipe(**kwargs).images[0]

def _run_controlnet_pipe_vram_safe(cn_pipe, kwargs):
    total_vram_gb = (
        torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
        if torch.cuda.is_available() else 99.0
    )
    try:
        if hasattr(cn_pipe, "enable_vae_tiling"):
            cn_pipe.enable_vae_tiling()
        if hasattr(cn_pipe, "enable_vae_slicing"):
            cn_pipe.enable_vae_slicing()
        if total_vram_gb < 20.0 and hasattr(cn_pipe, "enable_attention_slicing"):
            cn_pipe.enable_attention_slicing()
    except Exception:
        pass

    if total_vram_gb >= 20.0:
        return cn_pipe(**kwargs).images[0]

    # On <20 GB GPUs (e.g. T4 15 GB), denoise to latents, move ControlNet (~2.5 GB)
    # to CPU RAM before VAE decode so high-res Hires. fix decoding never OOMs.
    call_kwargs = dict(kwargs)
    call_kwargs["output_type"] = "latent"
    try:
        latents = cn_pipe(**call_kwargs).images
    finally:
        _offload_controlnets_to_cpu()
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    vae = cn_pipe.vae
    needs_upcasting = (vae.dtype == torch.float16 and getattr(vae.config, "force_upcast", False))
    if needs_upcasting:
        cn_pipe.upcast_vae()
        latents = latents.to(next(iter(vae.post_quant_conv.parameters())).dtype)
    else:
        latents = latents.to(vae.dtype)

    has_latents_mean = hasattr(vae.config, "latents_mean") and vae.config.latents_mean is not None
    has_latents_std = hasattr(vae.config, "latents_std") and vae.config.latents_std is not None
    if has_latents_mean and has_latents_std:
        latents_mean = torch.tensor(vae.config.latents_mean).view(1, 4, 1, 1).to(latents.device, latents.dtype)
        latents_std = torch.tensor(vae.config.latents_std).view(1, 4, 1, 1).to(latents.device, latents.dtype)
        latents = latents * latents_std / vae.config.scaling_factor + latents_mean
    else:
        latents = latents / vae.config.scaling_factor

    decoded = vae.decode(latents, return_dict=False)[0]
    if needs_upcasting:
        vae.to(dtype=torch.float16)
    image = cn_pipe.image_processor.postprocess(decoded, output_type="pil")[0]
    del latents, decoded
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return image

def _do_controlnet_preprocess(req: ControlNetPreprocessRequest):
    with generation_lock:
        _set_job_progress(f"Extracting ControlNet ({req.mode}) map...")
        raw_img = _decode_base64_image(req.image)
        out = _preprocess_controlnet_image(
            raw_img,
            mode=req.mode,
            width=req.width or 1024,
            height=req.height or 1024,
            low_threshold=req.low_threshold or 100,
            high_threshold=req.high_threshold or 200,
        )
        return {"image": _encode_image_to_base64(out), "mode": req.mode}

@app.post("/sdapi/v1/controlnet/preprocess")
async def controlnet_preprocess(req: ControlNetPreprocessRequest):
    async def stream_with_keepalive():
        loop = asyncio.get_running_loop()
        task = loop.run_in_executor(_EXECUTOR, _do_controlnet_preprocess, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(stream_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})

@app.post("/sdapi/v1/unload-checkpoint")
def unload_checkpoint():
    global CURRENT_BASE_MODEL_FILE, pipe, pipe_img2img, pipe_inpaint
    CURRENT_BASE_MODEL_FILE = None
    _unload_controlnets()
    if 'pipe' in globals() and pipe is not None:
        try: del pipe
        except: pass
    if 'pipe_img2img' in globals() and pipe_img2img is not None:
        try: del pipe_img2img
        except: pass
    if 'pipe_inpaint' in globals() and pipe_inpaint is not None:
        try: del pipe_inpaint
        except: pass
    pipe = None
    pipe_img2img = None
    pipe_inpaint = None
    gc.collect()
    torch.cuda.empty_cache()
    vram_free = torch.cuda.mem_get_info()[0] / (1024**3)
    return {"status": "ok", "vram_free_gb": round(vram_free, 2)}

def _is_vpred(path, name):
    """True for v-prediction SDXL checkpoints (e.g. NoobAI vpred)."""
    if any(t in str(name).lower() for t in ("vpred", "v-pred", "v_pred")):
        return True
    try:
        from safetensors import safe_open
        with safe_open(path, "pt") as f:
            return "v_pred" in f.keys()
    except Exception:
        return False


def _inject_anima_safetensors(target_pipe, model_path, label):
    try:
        print(f"Fast-injecting custom Anima weights from {label} directly to CUDA...")
        from safetensors.torch import load_file
        state_dict = load_file(model_path, device="cuda")
        t_dtype = target_pipe.transformer.dtype
        transformer_dict = {}
        for k, v in state_dict.items():
            if "transformer." in k:
                transformer_dict[k.replace("transformer.", "")] = v.to(dtype=t_dtype)
            elif "model.diffusion_model." not in k and "text_encoder" not in k and "vae" not in k:
                transformer_dict[k] = v.to(dtype=t_dtype)
        del state_dict
        if transformer_dict:
            target_pipe.transformer.load_state_dict(transformer_dict, strict=False)
            del transformer_dict
            torch.cuda.empty_cache()
            print("Successfully injected custom Anima transformer weights!")
    except Exception as e:
        print(f"Failed to inject custom Anima weights: {e}")

def _enable_anima_t4_fp16_autocast(target_pipe):
    # Tesla T4 (CC 7.5) lacks hardware bf16 Tensor Cores (~3x slower in emulated bf16).
    # Wrapping transformer.forward in fp16 autocast runs matmuls/attention on T4 FP16 Tensor Cores
    # while keeping LayerNorm/RMSNorm/Softmax in FP32 so it never overflows into black/NaN images.
    if not torch.cuda.is_available():
        return
    major, _ = torch.cuda.get_device_capability(0)
    if major < 8 and not getattr(target_pipe.transformer, "_hg_fp16_autocast", False):
        orig_forward = target_pipe.transformer.forward
        def _autocast_forward(*args, **kwargs):
            with torch.amp.autocast("cuda", dtype=torch.float16):
                return orig_forward(*args, **kwargs)
        target_pipe.transformer.forward = _autocast_forward
        target_pipe.transformer._hg_fp16_autocast = True
        print("Anima T4 acceleration enabled: FP16 Tensor Core autocast (FP32-safe norms).")

def _resolve_hf_token(req_token=None):
    token = (req_token or "").strip() if isinstance(req_token, str) else ""
    if not token:
        token = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN") or globals().get("HF_TOKEN") or "").strip()
    if token:
        os.environ["HF_TOKEN"] = token
        return token
    return None

def _check_supported_architecture(req_architecture, req_base_model_file="", req_model_name=""):
    arch_l = str(req_architecture or "").strip().lower()
    if not arch_l:
        return
    supported_tokens = ("sdxl", "illustrious", "noobai", "pony", "sd 1.5", "sd 1.4", "sd1", "anima", "flux", "krea", "moss")
    if any(tok in arch_l for tok in supported_tokens):
        return
    unsupported_tokens = (
        "sd 3", "sd3", "hidream", "qwen", "lumina", "chroma", "auraflow",
        "kolors", "hunyuan", "wan", "ltx", "cogvideo", "pixart", "cascade",
        "mochi", "z-image", "ovis", "svd", "playground"
    )
    if any(tok in arch_l for tok in unsupported_tokens):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported model architecture '{req_architecture}'. "
                f"HappyGen Studio currently supports: SDXL, Illustrious, NoobAI, Pony, SD 1.5, Anima, Flux, Krea 2, and MOSS Image."
            ),
        )

def _load_4bit_text_encoder(repo_id, token=None, cache_dir=None, trust_remote_code=False):
    """Load a large LLM/VLM text encoder (Qwen3-VL / Qwen3.5) in 4-bit NF4 on <24 GB GPUs."""
    try:
        import bitsandbytes  # noqa: F401
        from transformers import BitsAndBytesConfig as HFBitsAndBytesConfig
        from transformers import AutoModel
    except Exception as e:
        print(f"4-bit text encoder unavailable (bitsandbytes missing): {e}")
        return None

    bnb_cfg = HFBitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    load_kwargs = dict(
        subfolder="text_encoder",
        quantization_config=bnb_cfg,
        torch_dtype=torch.bfloat16,
        low_cpu_mem_usage=True,
        trust_remote_code=trust_remote_code,
        cache_dir=cache_dir,
    )
    if token:
        load_kwargs["token"] = token

    for cls_name in ("AutoModel", "AutoModelForImageTextToText", "AutoModelForCausalLM"):
        try:
            import transformers as _tf
            cls = getattr(_tf, cls_name, None)
            if cls is None:
                continue
            print(f"Loading 4-bit NF4 text encoder from {repo_id} via {cls_name}...")
            te = cls.from_pretrained(repo_id, **load_kwargs)
            print(f"Loaded 4-bit NF4 text encoder cleanly via {cls_name}.")
            return te
        except Exception as e:
            print(f"4-bit text encoder attempt ({cls_name}) skipped: {str(e)[:140]}")
    return None

def _inject_custom_transformer_safetensors(target_pipe, model_path, label):
    """Inject custom DiT .safetensors weights (e.g. MOSS Image fine-tunes) into target_pipe.transformer."""
    if not hasattr(target_pipe, "transformer") or target_pipe.transformer is None:
        return
    try:
        print(f"Injecting custom transformer weights from {label}...")
        from safetensors.torch import load_file
        state_dict = load_file(model_path, device="cpu")
        t_dtype = getattr(target_pipe.transformer, "dtype", torch.bfloat16)
        transformer_dict = {}
        for k, v in state_dict.items():
            clean_k = k
            if clean_k.startswith("transformer."):
                clean_k = clean_k[len("transformer."):]
            elif clean_k.startswith("model.diffusion_model."):
                clean_k = clean_k[len("model.diffusion_model."):]
            if clean_k.startswith("text_encoder") or clean_k.startswith("vae.") or clean_k.startswith("first_stage_model."):
                continue
            transformer_dict[clean_k] = v.to(dtype=t_dtype) if v.is_floating_point() else v
        del state_dict
        if transformer_dict:
            missing, unexpected = target_pipe.transformer.load_state_dict(transformer_dict, strict=False)
            print(f"Injected {len(transformer_dict)} tensors into transformer (missing={len(missing)}, unexpected={len(unexpected)}).")
            del transformer_dict
        import gc as _gc
        _gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception as e:
        print(f"Warning: Could not inject custom transformer weights from {label}: {e}")

def _switch_model_if_needed(req_base_model, civitai_api_key, hf_token=None):
    global CURRENT_BASE_MODEL_FILE, pipe, pipe_img2img, pipe_inpaint
    req_base_model_file = CURRENT_BASE_MODEL_FILE
    req_base_model_url = None
    req_architecture = "SDXL 1.0"
    req_model_name = ""
    if isinstance(req_base_model, dict):
        req_architecture = req_base_model.get("architecture") or "SDXL 1.0"
        req_base_model_file = req_base_model.get("fileName") or req_base_model_file
        req_base_model_url = req_base_model.get("downloadUrl")
        req_model_name = req_base_model.get("name", "") or ""
        if not req_base_model_file and req_base_model_url:
            safe_stem = re.sub(r'[^A-Za-z0-9._-]', '_', req_model_name or "model").strip('_') or "model"
            req_base_model_file = f"{safe_stem}.safetensors"
    elif isinstance(req_base_model, str) and req_base_model.strip():
        req_base_model_file = req_base_model.strip()

    is_krea2 = (
        "krea" in str(req_architecture).lower()
        or "krea" in str(req_base_model_file).lower()
        or "krea" in str(req_model_name).lower()
    )
    is_moss = (
        "moss" in str(req_architecture).lower()
        or "moss" in str(req_base_model_file).lower()
        or "moss" in str(req_model_name).lower()
    )

    need_load = (req_base_model_file != CURRENT_BASE_MODEL_FILE) or (globals().get("pipe") is None)
    if need_load:
        if not req_base_model_file and req_architecture != "Anima" and not is_moss and not is_krea2:
            # Try any already-downloaded checkpoint on disk before failing
            local_ckpts = sorted([f for f in os.listdir("/content/Models") if f.endswith(".safetensors")]) if os.path.isdir("/content/Models") else []
            if local_ckpts:
                req_base_model_file = local_ckpts[0]
            else:
                raise HTTPException(
                    status_code=400,
                    detail="No base model selected. Please pick a checkpoint in Model Explorer before generating.",
                )
        _check_supported_architecture(req_architecture, req_base_model_file, req_model_name)
        model_path = os.path.join("/content/Models", req_base_model_file or "")
        display_model = req_model_name or req_base_model_file or req_architecture
        if not os.path.isfile(model_path):
            if req_base_model_url and req_base_model_file:
                _set_job_progress(f"Downloading {display_model}...")
                success = download_civitai_model(req_base_model_url, model_path, civitai_api_key)
                if not success: raise HTTPException(status_code=400, detail=f"Failed to download {req_base_model_file}")
            else:
                if req_architecture != "Anima" and not is_moss and not is_krea2:
                    raise HTTPException(status_code=400, detail=f"Model '{req_base_model_file or 'unknown'}' has no downloadable checkpoint file. Please select another model.")
        _set_job_progress(f"Loading {display_model} into GPU...")
        # Fast-path: hot-swap Anima checkpoints directly on GPU (~2s)
        if (
            req_architecture == "Anima"
            and globals().get("CURRENT_ARCHITECTURE") == "Anima"
            and "pipe" in globals() and pipe is not None
            and hasattr(pipe, "transformer")
            and model_path.endswith(".safetensors")
            and os.path.exists(model_path)
            and req_base_model_file != "Anima-1.0-Base-Diffusers"
        ):
            _inject_anima_safetensors(pipe, model_path, req_base_model_file)
            CURRENT_BASE_MODEL_FILE = req_base_model_file
            return
        # Fast-path: hot-swap MOSS Image checkpoints without reloading 9B Qwen3.5 text encoder
        if (
            is_moss
            and globals().get("CURRENT_ARCHITECTURE") == "MOSS Image"
            and "pipe" in globals() and pipe is not None
            and hasattr(pipe, "transformer")
            and model_path.endswith(".safetensors")
            and os.path.exists(model_path)
        ):
            _inject_custom_transformer_safetensors(pipe, model_path, req_base_model_file)
            CURRENT_BASE_MODEL_FILE = req_base_model_file
            return
        if 'pipe' in globals() and pipe is not None:
            try: del pipe
            except: pass
        if 'pipe_img2img' in globals() and pipe_img2img is not None:
            try: del pipe_img2img
            except: pass
        if 'pipe_inpaint' in globals() and pipe_inpaint is not None:
            try: del pipe_inpaint
            except: pass
        pipe = None
        pipe_img2img = None
        pipe_inpaint = None
        CURRENT_BASE_MODEL_FILE = None
        _unload_controlnets()
        global _upscaler, _face_restorer, _clip_model, _clip_preprocess
        if '_upscaler' in globals() and _upscaler is not None:
            try: del _upscaler
            except: pass
            _upscaler = None
        if '_face_restorer' in globals() and _face_restorer is not None:
            try: del _face_restorer
            except: pass
            _face_restorer = None
        if '_clip_model' in globals() and _clip_model is not None:
            try: del _clip_model
            except: pass
            _clip_model = None
        if '_clip_preprocess' in globals() and _clip_preprocess is not None:
            try: del _clip_preprocess
            except: pass
            _clip_preprocess = None
            
        import gc
        gc.collect()
        torch.cuda.empty_cache()

        globals()["CURRENT_ARCHITECTURE"] = req_architecture
        globals()["_BASE_SCHED_CONFIG"] = None
        if req_architecture == "Anima":
            from diffusers import DiffusionPipeline
            pipe = DiffusionPipeline.from_pretrained(
                "CalamitousFelicitousness/Anima-1.0-Base-Diffusers",
                torch_dtype=torch.bfloat16,
                low_cpu_mem_usage=True,
                cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None,
                trust_remote_code=True,
                custom_pipeline="CalamitousFelicitousness/Anima-1.0-Base-Diffusers",
            )
            pipe.vae.enable_tiling()
            if hasattr(pipe.vae, "enable_slicing"):
                pipe.vae.enable_slicing()
            pipe = pipe.to("cuda")
            pipe.vae = pipe.vae.to(torch.float16)
            # Keep Anima transformer in native bfloat16 (FP16 overflows >65504 in DiT attention -> black image)

            if model_path.endswith(".safetensors") and os.path.exists(model_path) and req_base_model_file != "Anima-1.0-Base-Diffusers":
                _inject_anima_safetensors(pipe, model_path, req_base_model_file)

            pipe_img2img = pipe
            pipe_inpaint = pipe
        elif "SD 1.5" in req_architecture or "SD 1.4" in req_architecture:
            from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, StableDiffusionInpaintPipeline
            try:
                pipe = StableDiffusionPipeline.from_single_file(model_path, config="runwayml/stable-diffusion-v1-5", torch_dtype=torch.float16, use_safetensors=True, cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None, low_cpu_mem_usage=True).to("cuda")
            except Exception as e_sd15:
                err_sd15 = str(e_sd15)
                if "CLIPTextModel" in err_sd15 or "text_encoder" in err_sd15:
                    print("Missing text encoders in SD 1.5 checkpoint. Loading from base SD 1.5...")
                    from transformers import CLIPTextModel
                    text_encoder = CLIPTextModel.from_pretrained("runwayml/stable-diffusion-v1-5", subfolder="text_encoder", torch_dtype=torch.float16)
                    pipe = StableDiffusionPipeline.from_single_file(model_path, config="runwayml/stable-diffusion-v1-5", text_encoder=text_encoder, torch_dtype=torch.float16, use_safetensors=True, cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None, low_cpu_mem_usage=True).to("cuda")
                else:
                    raise e_sd15
            pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
            pipe_img2img = StableDiffusionImg2ImgPipeline(**pipe.components)
            pipe_inpaint = StableDiffusionInpaintPipeline(**pipe.components)
        elif is_krea2:
            active_hf_token = _resolve_hf_token(hf_token)
            try:
                from diffusers import Krea2Pipeline, Krea2Transformer2DModel
            except ImportError:
                raise HTTPException(
                    status_code=400,
                    detail="Krea 2 requires a newer diffusers build with Krea2Pipeline. Re-run Cell 1 to upgrade diffusers.",
                )

            is_krea_turbo = (
                "turbo" in str(req_base_model_file).lower()
                or "turbo" in str(req_architecture).lower()
                or "turbo" in str(req_model_name).lower()
            )
            base_repo = "krea/Krea-2-Turbo" if is_krea_turbo else "krea/Krea-2-Raw"
            if not active_hf_token:
                raise HTTPException(
                    status_code=401,
                    detail=(
                        f"Cannot access gated repo https://huggingface.co/{base_repo}. "
                        f"Krea 2 requires an approved HuggingFace account and Read token (HF_TOKEN). "
                        f"Accept the license at https://huggingface.co/{base_repo} and paste your token in Backend Server -> HuggingFace Token."
                    ),
                )

            total_vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3) if torch.cuda.is_available() else 0
            low_vram = total_vram_gb < 24
            cache_dir = CACHE_DIR if globals().get('CACHE_DIR') else None
            print(f"Loading Krea 2 checkpoint ({req_base_model_file}) with base repo {base_repo} (VRAM={total_vram_gb:.1f} GB)...")

            transformer = None
            if model_path.lower().endswith(".gguf") and os.path.exists(model_path):
                try:
                    import gguf  # noqa: F401
                except ImportError:
                    os.system("pip install -q gguf")
                from diffusers import GGUFQuantizationConfig
                print(f"Loading quantized GGUF Krea 2 transformer from {req_base_model_file}...")
                transformer = Krea2Transformer2DModel.from_single_file(
                    model_path,
                    quantization_config=GGUFQuantizationConfig(compute_dtype=torch.bfloat16),
                    torch_dtype=torch.bfloat16,
                    token=active_hf_token,
                    cache_dir=cache_dir,
                )
            elif model_path.lower().endswith(".safetensors") and os.path.exists(model_path):
                if low_vram:
                    try:
                        import bitsandbytes  # noqa: F401
                        from diffusers import BitsAndBytesConfig as DiffusersBnBConfig
                        print("Attempting 4-bit NF4 quantization for Krea 2 transformer on <24GB GPU...")
                        transformer = Krea2Transformer2DModel.from_single_file(
                            model_path,
                            quantization_config=DiffusersBnBConfig(
                                load_in_4bit=True,
                                bnb_4bit_quant_type="nf4",
                                bnb_4bit_compute_dtype=torch.bfloat16,
                            ),
                            torch_dtype=torch.bfloat16,
                            token=active_hf_token,
                            cache_dir=cache_dir,
                        )
                    except Exception as e_q:
                        print(f"4-bit Krea 2 single_file fallback to bfloat16: {str(e_q)[:140]}")
                        transformer = None
                if transformer is None:
                    transformer = Krea2Transformer2DModel.from_single_file(
                        model_path,
                        torch_dtype=torch.bfloat16,
                        token=active_hf_token,
                        cache_dir=cache_dir,
                    )

            pipe_kwargs = dict(
                torch_dtype=torch.bfloat16,
                low_cpu_mem_usage=True,
                token=active_hf_token,
                cache_dir=cache_dir,
            )
            if transformer is not None:
                pipe_kwargs["transformer"] = transformer
            if low_vram:
                q_te = _load_4bit_text_encoder(base_repo, token=active_hf_token, cache_dir=cache_dir)
                if q_te is not None:
                    pipe_kwargs["text_encoder"] = q_te

            pipe = Krea2Pipeline.from_pretrained(base_repo, **pipe_kwargs)

            if hasattr(pipe, "vae") and pipe.vae is not None:
                if hasattr(pipe.vae, "enable_tiling"):
                    pipe.vae.enable_tiling()
                if hasattr(pipe.vae, "enable_slicing"):
                    pipe.vae.enable_slicing()

            if total_vram_gb >= 38:
                pipe = pipe.to("cuda")
                print(f"Krea 2 loaded directly on GPU ({total_vram_gb:.1f} GB VRAM).")
            elif total_vram_gb >= 20:
                pipe.enable_model_cpu_offload()
                print(f"Krea 2 loaded with model CPU offload ({total_vram_gb:.1f} GB VRAM).")
            else:
                pipe.enable_sequential_cpu_offload()
                print(f"Krea 2 loaded with sequential CPU offload + 4-bit quantization ({total_vram_gb:.1f} GB VRAM).")

            globals()["CURRENT_ARCHITECTURE"] = "Krea 2 Turbo" if is_krea_turbo else "Krea 2"
            pipe_img2img = None
            pipe_inpaint = None
        elif is_moss:
            from diffusers import DiffusionPipeline
            base_repo = "OpenMOSS-Team/MOSS-Image-SFT"
            total_vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3) if torch.cuda.is_available() else 0
            low_vram = total_vram_gb < 24
            cache_dir = CACHE_DIR if globals().get('CACHE_DIR') else None
            print(f"Loading MOSS Image pipeline ({base_repo}) for {req_base_model_file} (VRAM={total_vram_gb:.1f} GB)...")

            moss_kwargs = dict(
                custom_pipeline="pipeline_moss_image",
                trust_remote_code=True,
                low_cpu_mem_usage=True,
                cache_dir=cache_dir,
            )
            if low_vram:
                q_te = _load_4bit_text_encoder(base_repo, cache_dir=cache_dir, trust_remote_code=True)
                if q_te is not None:
                    moss_kwargs["text_encoder"] = q_te

            try:
                pipe = DiffusionPipeline.from_pretrained(
                    base_repo,
                    torch_dtype={"default": torch.bfloat16, "vae": torch.float32},
                    **moss_kwargs,
                )
            except TypeError:
                pipe = DiffusionPipeline.from_pretrained(
                    base_repo,
                    torch_dtype=torch.bfloat16,
                    **moss_kwargs,
                )

            if model_path.lower().endswith(".safetensors") and os.path.exists(model_path):
                _inject_custom_transformer_safetensors(pipe, model_path, req_base_model_file)

            if hasattr(pipe, "vae") and pipe.vae is not None:
                if hasattr(pipe.vae, "enable_tiling"):
                    pipe.vae.enable_tiling()
                if hasattr(pipe.vae, "enable_slicing"):
                    pipe.vae.enable_slicing()

            if total_vram_gb >= 38:
                pipe = pipe.to("cuda")
                print(f"MOSS Image loaded directly on GPU ({total_vram_gb:.1f} GB VRAM).")
            elif total_vram_gb >= 20:
                pipe.enable_model_cpu_offload()
                print(f"MOSS Image loaded with model CPU offload ({total_vram_gb:.1f} GB VRAM).")
            else:
                pipe.enable_sequential_cpu_offload()
                print(f"MOSS Image loaded with sequential CPU offload + 4-bit text encoder ({total_vram_gb:.1f} GB VRAM).")

            globals()["CURRENT_ARCHITECTURE"] = "MOSS Image"
            pipe_img2img = None
            pipe_inpaint = None
        elif "Flux" in req_architecture:
            from diffusers import FluxPipeline
            active_hf_token = _resolve_hf_token(hf_token)
            pipe = FluxPipeline.from_single_file(
                model_path,
                torch_dtype=torch.bfloat16,
                low_cpu_mem_usage=True,
                token=active_hf_token,
                cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None,
            )
            pipe.enable_model_cpu_offload()
            pipe_img2img = None
            pipe_inpaint = None
        else:
            from diffusers import StableDiffusionXLPipeline, StableDiffusionXLImg2ImgPipeline, StableDiffusionXLInpaintPipeline
            try:
                from diffusers.models import AutoencoderKL
                print("Loading FP16 VAE fix for SDXL...")
                try:
                    vae = AutoencoderKL.from_pretrained("madebyollin/sdxl-vae-fp16-fix", torch_dtype=torch.float16, cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None)
                except Exception as e:
                    print("Failed to load VAE fix:", e)
                    vae = None
                pipe = StableDiffusionXLPipeline.from_single_file(model_path, vae=vae, torch_dtype=torch.float16, use_safetensors=True, cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None).to("cuda")
            except Exception as e:
                err_msg = str(e)
                if "UNet2DConditionModel" in err_msg or "label_emb" in err_msg or "from_pretrained" in err_msg:
                    print(f"Detected architecture mismatch. Falling back to SD 1.5 Pipeline... ({err_msg[:100]})")
                    from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, StableDiffusionInpaintPipeline
                    try:
                        pipe = StableDiffusionPipeline.from_single_file(model_path, config="runwayml/stable-diffusion-v1-5", torch_dtype=torch.float16, use_safetensors=True).to("cuda")
                    except Exception as e_sd15_fb:
                        err_sd15_fb = str(e_sd15_fb)
                        if "CLIPTextModel" in err_sd15_fb or "text_encoder" in err_sd15_fb:
                            print("Missing text encoders in SD 1.5 checkpoint. Loading from base SD 1.5...")
                            from transformers import CLIPTextModel
                            text_encoder = CLIPTextModel.from_pretrained("runwayml/stable-diffusion-v1-5", subfolder="text_encoder", torch_dtype=torch.float16)
                            pipe = StableDiffusionPipeline.from_single_file(model_path, config="runwayml/stable-diffusion-v1-5", text_encoder=text_encoder, torch_dtype=torch.float16, use_safetensors=True).to("cuda")
                        else:
                            raise e_sd15_fb
                    pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
                    pipe_img2img = StableDiffusionImg2ImgPipeline(**pipe.components)
                    pipe_inpaint = StableDiffusionInpaintPipeline(**pipe.components)
                    CURRENT_BASE_MODEL_FILE = req_base_model_file
                    return
                else:
                    from transformers import CLIPTextModel, CLIPTextModelWithProjection
                    print('Missing text encoders in checkpoint. Loading from base SDXL...')
                    text_encoder = CLIPTextModel.from_pretrained('stabilityai/stable-diffusion-xl-base-1.0', subfolder='text_encoder', torch_dtype=torch.float16)
                    text_encoder_2 = CLIPTextModelWithProjection.from_pretrained('stabilityai/stable-diffusion-xl-base-1.0', subfolder='text_encoder_2', torch_dtype=torch.float16)
                pipe = StableDiffusionXLPipeline.from_single_file(model_path, vae=vae, text_encoder=text_encoder, text_encoder_2=text_encoder_2, torch_dtype=torch.float16, use_safetensors=True, cache_dir=CACHE_DIR if globals().get('CACHE_DIR') else None).to('cuda')
            if _is_vpred(model_path, req_base_model_file):
                print("Detected v-prediction checkpoint: using v_prediction + zero-SNR scheduler settings.")
                pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(
                    pipe.scheduler.config, prediction_type="v_prediction",
                    rescale_betas_zero_snr=True, timestep_spacing="trailing")
            else:
                pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
            try:
                if hasattr(pipe, "enable_vae_tiling"): pipe.enable_vae_tiling()
                if hasattr(pipe, "enable_vae_slicing"): pipe.enable_vae_slicing()
            except Exception:
                pass
            pipe_img2img = StableDiffusionXLImg2ImgPipeline(vae=pipe.vae, text_encoder=pipe.text_encoder, text_encoder_2=pipe.text_encoder_2, tokenizer=pipe.tokenizer, tokenizer_2=pipe.tokenizer_2, unet=pipe.unet, scheduler=pipe.scheduler)
            pipe_inpaint = StableDiffusionXLInpaintPipeline(vae=pipe.vae, text_encoder=pipe.text_encoder, text_encoder_2=pipe.text_encoder_2, tokenizer=pipe.tokenizer, tokenizer_2=pipe.tokenizer_2, unet=pipe.unet, scheduler=pipe.scheduler)

        try:
            globals()["_BASE_SCHED_CONFIG"] = dict(pipe.scheduler.config)
        except Exception:
            globals()["_BASE_SCHED_CONFIG"] = None
        CURRENT_BASE_MODEL_FILE = req_base_model_file


def _manual_fuse_lora(target_pipe, lora_path, weight=1.0, is_unfuse=False):
    from safetensors.torch import load_file
    import torch
    multiplier = -float(weight) if is_unfuse else float(weight)
    state_dict = load_file(lora_path)
    module_map = {}
    for name, module in target_pipe.transformer.named_modules():
        if hasattr(module, "weight"):
            module_map[name] = module
    
    # Cosmos LoRA -> Diffusers Name Map
    cosmos_to_diffusers = {
        "adaln_modulation_self_attn.1": "norm1.linear_1",
        "adaln_modulation_self_attn.2": "norm1.linear_2",
        "self_attn.q_proj": "attn1.to_q",
        "self_attn.k_proj": "attn1.to_k",
        "self_attn.v_proj": "attn1.to_v",
        "self_attn.output_proj": "attn1.to_out.0",
        "adaln_modulation_cross_attn.1": "norm2.linear_1",
        "adaln_modulation_cross_attn.2": "norm2.linear_2",
        "cross_attn.q_proj": "attn2.to_q",
        "cross_attn.k_proj": "attn2.to_k",
        "cross_attn.v_proj": "attn2.to_v",
        "cross_attn.output_proj": "attn2.to_out.0",
        "adaln_modulation_mlp.1": "norm3.linear_1",
        "adaln_modulation_mlp.2": "norm3.linear_2",
        "mlp.layer1": "ff.net.0.proj",
        "mlp.layer2": "ff.net.2",
    }
    
    lora_groups = {}
    for key, tensor in state_dict.items():
        module_path = None
        weight_type = None
        if ".lora_A.weight" in key:
            module_path = key.replace(".lora_A.weight", "")
            weight_type = "down"
        elif ".lora_B.weight" in key:
            module_path = key.replace(".lora_B.weight", "")
            weight_type = "up"
        elif ".lora_down.weight" in key:
            module_path = key.replace(".lora_down.weight", "")
            weight_type = "down"
        elif ".lora_up.weight" in key:
            module_path = key.replace(".lora_up.weight", "")
            weight_type = "up"
        elif ".alpha" in key:
            module_path = key.replace(".alpha", "")
            weight_type = "alpha"
            
        if module_path is None: continue
        
        if module_path not in lora_groups: lora_groups[module_path] = {}
        if weight_type == "alpha":
            lora_groups[module_path]["alpha"] = tensor.item()
        else:
            lora_groups[module_path][weight_type] = tensor
            
    applied = 0
    for module_path, group in lora_groups.items():
        if "up" not in group or "down" not in group: continue
        
        target_module = None
        
        # 1. Try Kohya diffusers format (underscores)
        for diff_name in sorted(module_map.keys(), key=len, reverse=True):
            if diff_name.replace(".", "_") in module_path:
                target_module = module_map[diff_name]
                break
        # 2. Try original dot-based Cosmos/Diffusers format
        if target_module is None:
            stripped = module_path.replace("diffusion_model.", "").replace("blocks.", "transformer_blocks.")
            
            # Add handling for Kohya Cosmos format (e.g. lora_unet_blocks_0_cross_attn_k_proj)
            if "lora_unet_blocks_" in stripped:
                stripped = stripped.replace("lora_unet_blocks_", "transformer_blocks.")
                for cosmos_name, diffusers_name in cosmos_to_diffusers.items():
                    cosmos_under = cosmos_name.replace(".", "_")
                    if stripped.endswith("_" + cosmos_under):
                        stripped = stripped.replace("_" + cosmos_under, "." + diffusers_name)
                        break

            for cosmos_name, diffusers_name in cosmos_to_diffusers.items():
                if stripped.endswith("." + cosmos_name):
                    stripped = stripped.replace("." + cosmos_name, "." + diffusers_name)
                    break
            if stripped in module_map:
                target_module = module_map[stripped]
            
        if target_module is None: continue
        
        up = group["up"].to(device=target_module.weight.device, dtype=torch.float32)
        down = group["down"].to(device=target_module.weight.device, dtype=torch.float32)
        alpha = group.get("alpha", down.shape[0])
        rank = down.shape[0]
        scale = alpha / rank
        with torch.no_grad():
            if len(up.shape) == 2 and len(down.shape) == 2:
                delta = (up @ down) * scale * multiplier
                target_module.weight.data += delta.to(target_module.weight.dtype)
                applied += 1
            elif len(up.shape) == 4 and len(down.shape) == 4:
                up_s = up.squeeze()
                down_s = down.squeeze()
                if len(up_s.shape) == 2 and len(down_s.shape) == 2:
                    delta = (up_s @ down_s).unsqueeze(2).unsqueeze(3) * scale * multiplier
                    target_module.weight.data += delta.to(target_module.weight.dtype)
                    applied += 1
                    
    action = "unfuse" if is_unfuse else "fuse"
    print(f"Manual LoRA {action}: matched {applied} layers from {len(state_dict)} keys ({len(lora_groups)} groups)")
    if applied == 0 and not is_unfuse:
        sample_keys = list(lora_groups.keys())[:5]
        raise ValueError(f"LoRA key mismatch! Still 0 layers matched. Checked {len(lora_groups)} groups. Sample keys: {sample_keys}")
    return applied

_lora_counter = 0

def _apply_loras(target_pipe, loras, api_key, warnings_list=None):
    # Monkeypatch diffusers PEFT bug for empty rank_dict in LyCORIS text encoders
    import diffusers.utils.peft_utils
    if not hasattr(diffusers.utils.peft_utils, "_orig_get_peft_kwargs"):
        diffusers.utils.peft_utils._orig_get_peft_kwargs = diffusers.utils.peft_utils.get_peft_kwargs
        def _patched_get_peft_kwargs(rank_dict, *args, **kwargs):
            if not rank_dict:
                return {"r": 8, "lora_alpha": 8, "target_modules": []}
            return diffusers.utils.peft_utils._orig_get_peft_kwargs(rank_dict, *args, **kwargs)
        diffusers.utils.peft_utils.get_peft_kwargs = _patched_get_peft_kwargs

    if warnings_list is None: warnings_list = []
    global _lora_counter
    loaded_adapters = []
    loaded_weights = []
    manual_fused = []
    if not loras or not target_pipe: return loaded_adapters, manual_fused

    # Clean up any stale adapters from previous generations
    try:
        existing = getattr(target_pipe, 'get_list_adapters', lambda: {})()
        if existing:
            existing_names = list(set(n for names in existing.values() for n in names)) if isinstance(existing, dict) else list(existing)
            if existing_names:
                try: target_pipe.delete_adapters(existing_names)
                except: pass
        try: target_pipe.unload_lora_weights()
        except: pass
    except:
        pass

    is_anima = hasattr(target_pipe, "transformer") and not hasattr(target_pipe, "unet")
    for item in loras:
        name = item if isinstance(item, str) else item.get("fileName") or item.get("name")
        weight = 0.85 if isinstance(item, str) else float(item.get("weight", 0.85))
        if not name: continue
        lora_file = name if name.endswith(".safetensors") else f"{name}.safetensors"
        lora_path = os.path.join("/content/LoRAs", lora_file)
        lora_url = item.get("downloadUrl") if isinstance(item, dict) else None
        if not os.path.exists(lora_path) and lora_url:
            download_civitai_model(lora_url, lora_path, api_key)
        if os.path.exists(lora_path) and lora_file != CURRENT_BASE_MODEL_FILE and lora_file != os.path.basename(LIGHTNING_PATH):
            if is_anima:
                try:
                    _manual_fuse_lora(target_pipe, lora_path, weight=weight, is_unfuse=False)
                    manual_fused.append((lora_path, weight))
                    print(f"Manually fused LoRA {lora_file} (weight: {weight})")
                except Exception as e:
                    warnings_list.append(f"Failed to manually fuse LoRA {lora_file}: {e}")
            else:
                try:
                    _lora_counter += 1
                    adapter_id = f"lora_{_lora_counter}"
                    try:
                        target_pipe.load_lora_weights("/content/LoRAs", weight_name=lora_file, adapter_name=adapter_id)
                    except Exception as peft_e:
                        if "No `target_modules` passed" in str(peft_e) or "target_parameters" in str(peft_e):
                            if hasattr(target_pipe, "delete_adapters"):
                                try: target_pipe.delete_adapters([adapter_id])
                                except: pass
                            elif hasattr(target_pipe.unet, "delete_adapters"):
                                try: target_pipe.unet.delete_adapters(adapter_id)
                                except: pass
                                
                            from safetensors.torch import load_file
                            import builtins
                            __import__('os')
                            sd = load_file(__import__('os').path.join("/content/LoRAs", lora_file))
                            unet_only_sd = {k: v for k, v in sd.items() if "text_encoder" not in k and "lora_te" not in k}
                            target_pipe.load_lora_weights(unet_only_sd, adapter_name=adapter_id)
                            print(f"Fallback UNet-only load for {lora_file} succeeded!")
                        else:
                            raise peft_e
                    loaded_weights.append(weight)
                    loaded_adapters.append(adapter_id)
                except Exception as e:
                    if "list index out of range" in str(e):
                        try:
                            if "lycoris" not in sys.modules:
                                print("Installing lycoris-lora to handle advanced LoRA formats...")
                                os.system("pip install -q lycoris-lora")
                            # Use strictly unique adapter names for each attempt
                            import uuid
                            fb1 = adapter_id + "_fb1_" + uuid.uuid4().hex[:6]
                            try:
                                target_pipe.load_lora_weights("/content/LoRAs", weight_name=lora_file, adapter_name=fb1)
                                loaded_adapters.append(fb1)
                                loaded_weights.append(weight)
                            except Exception:
                                fb2 = adapter_id + "_fb2_" + uuid.uuid4().hex[:6]
                                target_pipe.load_lora_weights("/content/LoRAs", weight_name=lora_file, adapter_name=fb2, use_peft=False)
                                loaded_adapters.append(fb2)
                                loaded_weights.append(weight)
                            continue
                        except Exception as e2:
                            import traceback
                            warnings_list.append(f"Failed to load LoRA '{lora_file}'. Unsupported format or architecture mismatch. Error: {e} | Fallback Error: {e2} | Traceback: {traceback.format_exc()}")
                    else:
                        import traceback
                        warnings_list.append(f"Failed to load LoRA '{lora_file}'. Unsupported format (e.g. LyCORIS) or architecture mismatch. Error: {e} | Traceback: {traceback.format_exc()}")
    if loaded_adapters:
        target_pipe.set_adapters(loaded_adapters, adapter_weights=loaded_weights)
    return loaded_adapters, manual_fused


def set_sampler(pipeline, sampler_name, schedule_name="Automatic"):
    if not sampler_name or sampler_name == "Default":
        return
    if not hasattr(pipeline, "unet"):   # Anima/Flux use flow-matching schedulers
        return
        
    try:
        import inspect
        from diffusers import (
            EulerAncestralDiscreteScheduler,
            EulerDiscreteScheduler,
            HeunDiscreteScheduler,
            KDPM2DiscreteScheduler,
            KDPM2AncestralDiscreteScheduler,
            DPMSolverMultistepScheduler,
            DPMSolverSinglestepScheduler,
            DPMSolverSDEScheduler,
            LCMScheduler,
            UniPCMultistepScheduler,
            LMSDiscreteScheduler,
            DDIMScheduler
        )
        try:
            from diffusers import TCDScheduler
        except Exception:
            TCDScheduler = LCMScheduler
        
        SAMPLERS = {
            "Euler a": (EulerAncestralDiscreteScheduler, {}),
            "Euler": (EulerDiscreteScheduler, {}),
            "Euler (trailing)": (EulerDiscreteScheduler, {"timestep_spacing": "trailing"}),
            "Heun": (HeunDiscreteScheduler, {}),
            "DPM2": (KDPM2DiscreteScheduler, {}),
            "DPM2 a": (KDPM2AncestralDiscreteScheduler, {}),
            "DPM++ 2S a": (DPMSolverSinglestepScheduler, {"solver_order": 2}),
            "DPM++ 2M": (DPMSolverMultistepScheduler, {}),
            "DPM++ 2M SDE": (DPMSolverMultistepScheduler, {"algorithm_type": "sde-dpmsolver++"}),
            "DPM++ 3M SDE": (DPMSolverMultistepScheduler, {"algorithm_type": "sde-dpmsolver++", "solver_order": 3}),
            "DPM++ SDE": (DPMSolverSDEScheduler, {}),
            "LCM": (LCMScheduler, {}),
            "TCD": (TCDScheduler, {}),
            "UniPC": (UniPCMultistepScheduler, {}),
            "LMS": (LMSDiscreteScheduler, {}),
            "DDIM": (DDIMScheduler, {}),
        }
        
        SCHEDULES = {
            "Automatic": {},
            "Karras": {"use_karras_sigmas": True},
            "SGM Uniform": {"timestep_spacing": "trailing"},
            "Exponential": {"use_exponential_sigmas": True},
            "Beta": {"use_beta_sigmas": True},
        }
        
        if sampler_name not in SAMPLERS:
            return
            
        cls, cfg = SAMPLERS[sampler_name]
        extra = dict(cfg)
        
        # safely inject schedule options
        accepted = inspect.signature(cls.__init__).parameters
        for k, v in SCHEDULES.get(schedule_name, {}).items():
            if k in accepted:
                extra[k] = v
        # Preserve original config
        original_config = globals().get("_BASE_SCHED_CONFIG") or pipeline.scheduler.config
        new_sched = cls.from_config(original_config, **extra)
        for _p in (pipeline, globals().get("pipe_img2img"), globals().get("pipe_inpaint")):
            if _p is not None and hasattr(_p, "scheduler"):
                _p.scheduler = new_sched
        
    except Exception as e:
        print(f"Failed to set sampler {sampler_name} with schedule {schedule_name}: {e}")

def _do_txt2img(req: Txt2ImgRequest):
    global shared_interrupt_flag
    with generation_lock:
        shared_interrupt_flag = False
        _switch_model_if_needed(req.base_model, req.civitai_api_key, getattr(req, "hf_token", ""))
        if globals().get("pipe") is None:
            raise HTTPException(status_code=400, detail="No base model is loaded. Please select a checkpoint in Model Explorer and try again.")
        seed = req.seed if (req.seed is not None and req.seed >= 0) else int(torch.randint(0, 2**32, (1,)).item())
        generator = torch.Generator("cuda").manual_seed(seed)
        warnings = []
        if req.loras:
            _set_job_progress(f"Applying {len(req.loras)} LoRA(s)...")
        loaded_adapters , manual_fused = _apply_loras(pipe, req.loras, req.civitai_api_key, warnings)
        is_pony = "pony" in str(req.base_model).lower() or "pony" in str(globals().get("CURRENT_BASE_MODEL_FILE", "")).lower()
        if is_pony:
            prompt_str = req.prompt if "score_" in req.prompt else f"score_9, score_8_up, score_7_up, source_anime, {req.prompt}"
            neg_prompt_str = req.negative_prompt if req.negative_prompt and "score_" in req.negative_prompt else f"score_4, score_5, score_6, score_4_up, score_5_up, score_6_up, rating_explicit, {req.negative_prompt or ''}"
        else:
            prompt_str = req.prompt
            neg_prompt_str = req.negative_prompt

        with torch.inference_mode():
            import sys, os
            if "compel" not in sys.modules:
                os.system("pip install -q compel")
            
            prompt_embeds = None
            pooled_prompt_embeds = None
            negative_prompt_embeds = None
            negative_pooled_prompt_embeds = None
            compel_obj = None
        
            # Don't use compel for Flux, Anima, Krea 2, or MOSS Image (T5 / Qwen3 encoders)
            is_krea2_pipe = "Krea2" in str(type(pipe)) or "Krea 2" in str(globals().get("CURRENT_ARCHITECTURE", ""))
            is_moss_pipe = globals().get("CURRENT_ARCHITECTURE") == "MOSS Image" or "moss" in str(type(pipe)).lower()
            is_custom_arch = "Flux" in str(type(pipe)) or "Anima" in str(type(pipe)) or is_krea2_pipe or is_moss_pipe
            if not is_custom_arch:
                try:
                    from compel import Compel, ReturnedEmbeddingsType
                    if hasattr(pipe, 'tokenizer_2') and pipe.tokenizer_2 is not None:
                        compel_obj = Compel(tokenizer=[pipe.tokenizer, pipe.tokenizer_2], text_encoder=[pipe.text_encoder, pipe.text_encoder_2], returned_embeddings_type=ReturnedEmbeddingsType.PENULTIMATE_HIDDEN_STATES_NON_NORMALIZED, requires_pooled=[False, True], truncate_long_prompts=False)
                        prompt_embeds, pooled_prompt_embeds = compel_obj(prompt_str)
                        if neg_prompt_str:
                            negative_prompt_embeds, negative_pooled_prompt_embeds = compel_obj(neg_prompt_str)

                            if prompt_embeds.shape[1] > negative_prompt_embeds.shape[1]:
                                pad_len = prompt_embeds.shape[1] - negative_prompt_embeds.shape[1]
                                padding = torch.zeros((negative_prompt_embeds.shape[0], pad_len, negative_prompt_embeds.shape[2]), device=negative_prompt_embeds.device, dtype=negative_prompt_embeds.dtype)
                                negative_prompt_embeds = torch.cat([negative_prompt_embeds, padding], dim=1)
                            elif negative_prompt_embeds.shape[1] > prompt_embeds.shape[1]:
                                pad_len = negative_prompt_embeds.shape[1] - prompt_embeds.shape[1]
                                padding = torch.zeros((prompt_embeds.shape[0], pad_len, prompt_embeds.shape[2]), device=prompt_embeds.device, dtype=prompt_embeds.dtype)
                                prompt_embeds = torch.cat([prompt_embeds, padding], dim=1)
                    elif hasattr(pipe, 'tokenizer') and pipe.tokenizer is not None and not hasattr(pipe, 'tokenizer_3'):
                        compel_obj = Compel(tokenizer=pipe.tokenizer, text_encoder=pipe.text_encoder, truncate_long_prompts=False)
                        prompt_embeds = compel_obj(prompt_str)
                        if neg_prompt_str:
                            negative_prompt_embeds = compel_obj(neg_prompt_str)

                            if prompt_embeds.shape[1] > negative_prompt_embeds.shape[1]:
                                pad_len = prompt_embeds.shape[1] - negative_prompt_embeds.shape[1]
                                padding = torch.zeros((negative_prompt_embeds.shape[0], pad_len, negative_prompt_embeds.shape[2]), device=negative_prompt_embeds.device, dtype=negative_prompt_embeds.dtype)
                                negative_prompt_embeds = torch.cat([negative_prompt_embeds, padding], dim=1)
                            elif negative_prompt_embeds.shape[1] > prompt_embeds.shape[1]:
                                pad_len = negative_prompt_embeds.shape[1] - prompt_embeds.shape[1]
                                padding = torch.zeros((prompt_embeds.shape[0], pad_len, prompt_embeds.shape[2]), device=prompt_embeds.device, dtype=prompt_embeds.dtype)
                                prompt_embeds = torch.cat([prompt_embeds, padding], dim=1)
                except Exception as e:
                    print(f"Compel encoding failed: {e}")
            kwargs = {
                "num_inference_steps": req.steps,
                "guidance_scale": req.cfg_scale,
                "width": req.width,
                "height": req.height,
                "generator": generator
            }
        
            if is_custom_arch:
                kwargs["prompt"] = prompt_str
                if is_krea2_pipe:
                    if globals().get("CURRENT_ARCHITECTURE") == "Krea 2 Turbo":
                        kwargs["guidance_scale"] = 0.0
                    elif kwargs.get("guidance_scale", 0) > 0 and neg_prompt_str:
                        kwargs["negative_prompt"] = neg_prompt_str
                elif is_moss_pipe:
                    kwargs["generator"] = torch.Generator("cpu").manual_seed(seed)
                    try:
                        import inspect as _insp
                        if "negative_prompt" in _insp.signature(pipe.__call__).parameters and neg_prompt_str:
                            kwargs["negative_prompt"] = neg_prompt_str
                    except Exception:
                        pass
                elif "Flux" not in str(type(pipe)):
                    kwargs["negative_prompt"] = neg_prompt_str
            else:
                if prompt_embeds is not None:
                    kwargs["prompt_embeds"] = prompt_embeds
                    if negative_prompt_embeds is not None: kwargs["negative_prompt_embeds"] = negative_prompt_embeds
                    if pooled_prompt_embeds is not None: kwargs["pooled_prompt_embeds"] = pooled_prompt_embeds
                    if negative_pooled_prompt_embeds is not None: kwargs["negative_pooled_prompt_embeds"] = negative_pooled_prompt_embeds
                else:
                    kwargs["prompt"] = prompt_str
                    if neg_prompt_str: kwargs["negative_prompt"] = neg_prompt_str

            if hasattr(req, 'sampler'): set_sampler(pipe, req.sampler, getattr(req, 'schedule', 'Automatic'))
            if getattr(req, 'controlnet', None):
                _set_job_progress("Preparing ControlNet...")
            cn_pipe, cn_kwargs = _build_controlnet_pipe_and_kwargs(pipe, getattr(req, 'controlnet', None), req.width, req.height, warnings)
            if getattr(req, 'regions', None):
                _set_job_progress(f"Encoding {len(req.regions)} character regions...")
            regional_handle = _install_regional_attention(
                pipe,
                getattr(req, 'regions', None),
                req.width,
                req.height,
                base_ratio=getattr(req, 'regional_base_ratio', 0.25) or 0.25,
                compel_obj=compel_obj,
                is_pony=is_pony,
                warnings=warnings,
                total_steps=req.steps,
                isolate_self_attn=True,
            )
            regional_step_state = regional_handle[2] if regional_handle else None
            try:
                _set_job_progress(f"Generating image ({req.steps} steps)...")
                if cn_pipe is not None:
                    kwargs.update(cn_kwargs)
                    _attach_step_callback_if_supported(cn_pipe, kwargs, req.steps, label="Generating", step_state=regional_step_state)
                    image = _run_controlnet_pipe_vram_safe(cn_pipe, kwargs)
                else:
                    _attach_step_callback_if_supported(pipe, kwargs, req.steps, label="Generating", step_state=regional_step_state)
                    image = _run_pipe_vram_safe(pipe, kwargs)
            finally:
                _restore_regional_attention(regional_handle)
                if manual_fused:
                    for _lp, _lw in manual_fused:
                        try: _manual_fuse_lora(pipe, _lp, weight=_lw, is_unfuse=True)
                        except: pass
                if loaded_adapters:
                    try: pipe.delete_adapters(loaded_adapters)
                    except: pass
                gc.collect()
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()

        img_id = _cache_server_image(image)
        return {"images": [_encode_image_to_base64(image)], "image_ids": [img_id] if img_id else [], "source": f"Google Colab Cloud GPU ({torch.cuda.get_device_name(0)})", "warnings": warnings}

@app.post("/sdapi/v1/txt2img")
async def txt2img(req: Txt2ImgRequest):
    async def generate_with_keepalive():
        loop = asyncio.get_running_loop()
        task = loop.run_in_executor(_EXECUTOR, _do_txt2img, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(generate_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


def _anima_img2img(pipe, prompt, negative_prompt, init_image, strength, num_inference_steps, guidance_scale, generator, mask_image=None):
    device = pipe._execution_device
    transformer_dtype = pipe.transformer.dtype

    import math
    import numpy as np
    import torch
    import PIL

    total_vram_gb = (
        torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
        if torch.cuda.is_available() else 99.0
    )
    low_vram = total_vram_gb < 24.0

    image = init_image.convert("RGB")
    orig_w, orig_h = image.size
    work_mask = mask_image

    # On <24 GB GPUs (e.g. T4 15 GB, which runs bfloat16 attention in O(N^2) math SDPA),
    # capping the DiT pass to ~1.57M pixels (e.g. 1536x1024) keeps attention under ~1.2 GiB
    # instead of exploding to 6+ GiB during 2x Hires. fix, then upscales cleanly to target size.
    max_anima_pixels = 1536 * 1024
    if low_vram and (orig_w * orig_h) > max_anima_pixels:
        scale_down = math.sqrt(max_anima_pixels / float(orig_w * orig_h))
        work_w = max(256, int(round((orig_w * scale_down) / 16.0)) * 16)
        work_h = max(256, int(round((orig_h * scale_down) / 16.0)) * 16)
        print(f"Anima low-VRAM Img2Img/Hires cap: running DiT at {work_w}x{work_h} (target {orig_w}x{orig_h}) on {total_vram_gb:.1f}GB GPU")
        image = image.resize((work_w, work_h), PIL.Image.Resampling.LANCZOS)
        if work_mask is not None:
            work_mask = work_mask.resize((work_w, work_h), PIL.Image.Resampling.LANCZOS)

    # Ensure text_encoder is on device for encode_prompt, then offload it to CPU before DiT denoising on <24 GB GPUs
    offloaded_te = False
    if hasattr(pipe, "text_encoder") and pipe.text_encoder is not None:
        try:
            pipe.text_encoder.to(device)
        except Exception:
            pass

    prompt_embeds, negative_prompt_embeds = pipe.encode_prompt(
        prompt=prompt, negative_prompt=negative_prompt, do_classifier_free_guidance=True,
        num_images_per_prompt=1, device=device
    )

    if low_vram and hasattr(pipe, "text_encoder") and pipe.text_encoder is not None:
        try:
            pipe.text_encoder.to("cpu")
            offloaded_te = True
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    try:
        image_np = np.array(image).astype(np.float32) / 255.0
        image_tensor = torch.from_numpy(image_np).permute(2, 0, 1).unsqueeze(0).to(device, dtype=pipe.vae.dtype)
        image_tensor = image_tensor * 2.0 - 1.0
        try:
            scale = pipe.vae.config.get("scaling_factor", 0.13025) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "scaling_factor", 0.13025)
            shift = pipe.vae.config.get("shift_factor", 0.0) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "shift_factor", 0.0)
            latents = pipe.vae.encode(image_tensor).latent_dist.sample(generator=generator)
            if hasattr(pipe.vae.config, "latents_mean") and getattr(pipe.vae.config, "latents_mean", None) is not None:
                l_mean = torch.tensor(pipe.vae.config.latents_mean).to(latents.device, latents.dtype)
                l_std = torch.tensor(pipe.vae.config.latents_std).to(latents.device, latents.dtype)
                for _ in range(latents.ndim - 2):
                    l_mean = l_mean.unsqueeze(-1)
                    l_std = l_std.unsqueeze(-1)
                latents = (latents - l_mean) / l_std
            else:
                latents = (latents - shift) * scale
        except Exception as e:
            if "expected 5" in str(e) or "5D" in str(e):
                image_tensor = image_tensor.unsqueeze(2)
                scale = pipe.vae.config.get("scaling_factor", 0.13025) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "scaling_factor", 0.13025)
                shift = pipe.vae.config.get("shift_factor", 0.0) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "shift_factor", 0.0)
                latents = pipe.vae.encode(image_tensor).latent_dist.sample(generator=generator)
                if hasattr(pipe.vae.config, "latents_mean") and getattr(pipe.vae.config, "latents_mean", None) is not None:
                    l_mean = torch.tensor(pipe.vae.config.latents_mean).to(latents.device, latents.dtype)
                    l_std = torch.tensor(pipe.vae.config.latents_std).to(latents.device, latents.dtype)
                    for _ in range(latents.ndim - 2):
                        l_mean = l_mean.unsqueeze(-1)
                        l_std = l_std.unsqueeze(-1)
                    latents = (latents - l_mean) / l_std
                else:
                    latents = (latents - shift) * scale
            else:
                raise e
        del image_tensor
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

        clean_latents = latents.clone() if work_mask is not None else None

        mask_tensor = None
        if work_mask is not None:
            mask_np = np.array(work_mask.convert("L")).astype(np.float32) / 255.0
            mask_tensor = torch.from_numpy(mask_np).unsqueeze(0).unsqueeze(0).to(device, dtype=transformer_dtype)
            import torch.nn.functional as F
            if latents.ndim == 5:
                mask_tensor = mask_tensor.unsqueeze(2)
                mask_tensor = F.interpolate(mask_tensor, size=(latents.shape[2], latents.shape[3], latents.shape[4]), mode="trilinear", align_corners=False)
            else:
                mask_tensor = F.interpolate(mask_tensor, size=(latents.shape[2], latents.shape[3]), mode="bilinear", align_corners=False)

        pipe.scheduler.set_timesteps(num_inference_steps, device=device)
        timesteps = pipe.scheduler.timesteps

        init_step = int(num_inference_steps * (1 - strength))
        init_step = max(0, min(init_step, num_inference_steps - 1))
        timesteps = timesteps[init_step:]

        noise = torch.randn_like(latents, generator=generator)
        if hasattr(pipe.scheduler, "scale_noise"):
            latent_timestep = timesteps[:1].repeat(latents.shape[0])
            latents = pipe.scheduler.scale_noise(latents, latent_timestep, noise)
        else:
            sigma = pipe.scheduler.sigmas[init_step]
            latents = latents * (1.0 - sigma) + noise * sigma

        padding_mask = latents.new_zeros(1, 1, latents.shape[-2], latents.shape[-1], dtype=transformer_dtype)

        with pipe.progress_bar(total=len(timesteps)) as progress_bar:
            for i, t in enumerate(timesteps):
                sigma = pipe.scheduler.sigmas[i + init_step]
                timestep = sigma.expand(latents.shape[0]).to(transformer_dtype)

                latent_model_input = latents.to(transformer_dtype)
                use_cfg = guidance_scale > 1.0
                velocity = pipe.transformer(
                    hidden_states=latent_model_input, timestep=timestep,
                    encoder_hidden_states=prompt_embeds, padding_mask=padding_mask, return_dict=False
                )[0].float()

                if use_cfg:
                    velocity_uncond = pipe.transformer(
                        hidden_states=latent_model_input, timestep=timestep,
                        encoder_hidden_states=negative_prompt_embeds, padding_mask=padding_mask, return_dict=False
                    )[0].float()
                    velocity = velocity_uncond + guidance_scale * (velocity - velocity_uncond)

                latents = pipe.scheduler.step(velocity, t, latents, return_dict=False)[0]

                if mask_tensor is not None:
                    if (i + 1) < len(timesteps):
                        if hasattr(pipe.scheduler, "scale_noise"):
                            next_t = timesteps[i + 1]
                            latent_timestep_next = next_t.repeat(latents.shape[0]).to(device) if next_t.dim() == 0 else next_t.clone().detach().to(device).repeat(latents.shape[0])
                            bg_at_next = pipe.scheduler.scale_noise(clean_latents, latent_timestep_next, noise)
                        else:
                            sigma_next = pipe.scheduler.sigmas[i + init_step + 1] if (i + init_step + 1) < len(pipe.scheduler.sigmas) else 0.0
                            bg_at_next = clean_latents * (1.0 - sigma_next) + noise * sigma_next
                    else:
                        bg_at_next = clean_latents

                    latents = latents * mask_tensor + bg_at_next * (1.0 - mask_tensor)
                progress_bar.update()

        if hasattr(pipe.vae.config, "latents_mean") and pipe.vae.config.latents_mean is not None:
            latents_mean = torch.tensor(pipe.vae.config.latents_mean).to(latents.device, latents.dtype)
            latents_std = torch.tensor(pipe.vae.config.latents_std).to(latents.device, latents.dtype)
            for _ in range(latents.ndim - 2):
                latents_mean = latents_mean.unsqueeze(-1)
                latents_std = latents_std.unsqueeze(-1)
            latents = (latents * latents_std) + latents_mean
        else:
            scale_dec = pipe.vae.config.get("scaling_factor", 0.13025) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "scaling_factor", 0.13025)
            shift_dec = pipe.vae.config.get("shift_factor", 0.0) if hasattr(pipe.vae.config, "get") else getattr(pipe.vae.config, "shift_factor", 0.0)
            latents = (latents / scale_dec) + shift_dec

        decoded = pipe.vae.decode(latents.to(pipe.vae.dtype), return_dict=False)[0]

        if hasattr(pipe, "image_processor"):
            out_imgs = pipe.image_processor.postprocess(decoded, output_type="pil")
            final_pil = out_imgs[0]
        elif hasattr(pipe, "video_processor"):
            video = pipe.video_processor.postprocess_video(decoded, output_type="pil")
            final_pil = video[0][0]
        else:
            decoded_img = (decoded / 2 + 0.5).clamp(0, 1)
            decoded_img = decoded_img.cpu().permute(0, 2, 3, 1).float().numpy()
            final_pil = PIL.Image.fromarray((decoded_img[0] * 255).astype(np.uint8))

        del latents, decoded
        if final_pil.size != (orig_w, orig_h):
            final_pil = final_pil.resize((orig_w, orig_h), PIL.Image.Resampling.LANCZOS)

        if mask_image is not None:
            mask_image_resized = mask_image.convert("L").resize(final_pil.size, PIL.Image.Resampling.LANCZOS)
            orig_image_resized = init_image.convert("RGB").resize(final_pil.size, PIL.Image.Resampling.LANCZOS)
            final_pil = PIL.Image.composite(final_pil, orig_image_resized, mask_image_resized)

        return final_pil
    finally:
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        if offloaded_te and hasattr(pipe, "text_encoder") and pipe.text_encoder is not None:
            try:
                pipe.text_encoder.to(device)
            except Exception:
                pass

def _do_img2img(req: Img2ImgRequest):
    global shared_interrupt_flag
    with generation_lock:
        shared_interrupt_flag = False
        _switch_model_if_needed(req.base_model, req.civitai_api_key, getattr(req, "hf_token", ""))
        is_inpaint = req.mask is not None and len(req.mask) > 10
        active_pipe = pipe_inpaint if is_inpaint else pipe_img2img
        is_anima = globals().get("CURRENT_ARCHITECTURE") == "Anima" or ("anima" in str(req.base_model).lower() and "animagine" not in str(req.base_model).lower())
        if not active_pipe and not is_anima: raise HTTPException(status_code=400, detail="This feature is not supported on this model architecture yet.")
        seed = req.seed if (req.seed is not None and req.seed >= 0) else int(torch.randint(0, 2**32, (1,)).item())
        generator = torch.Generator("cuda").manual_seed(seed)
        init_image = _decode_base64_image(req.init_images[0]).resize((req.width, req.height), PIL.Image.LANCZOS)
        warnings = []
        loaded_adapters , manual_fused = _apply_loras(active_pipe, req.loras, req.civitai_api_key, warnings)
        is_pony = "pony" in str(req.base_model).lower() or "pony" in str(globals().get("CURRENT_BASE_MODEL_FILE", "")).lower()
        if is_pony:
            prompt_str = req.prompt if "score_" in req.prompt else f"score_9, score_8_up, score_7_up, source_anime, {req.prompt}"
            neg_prompt_str = req.negative_prompt if req.negative_prompt and "score_" in req.negative_prompt else f"score_4, score_5, score_6, score_4_up, score_5_up, score_6_up, rating_explicit, {req.negative_prompt or ''}"
        else:
            prompt_str = req.prompt
            neg_prompt_str = req.negative_prompt

        if active_pipe is not None:
            try:
                if hasattr(active_pipe, 'enable_vae_tiling'): active_pipe.enable_vae_tiling()
                if hasattr(active_pipe, 'enable_vae_slicing'): active_pipe.enable_vae_slicing()
            except Exception:
                pass
        with torch.inference_mode():
            kwargs = dict(prompt=prompt_str, negative_prompt=neg_prompt_str, image=init_image, strength=req.denoising_strength, num_inference_steps=req.steps, guidance_scale=req.cfg_scale, generator=generator)
            if is_inpaint:
                mask_img = _decode_base64_image(req.mask).resize((req.width, req.height), PIL.Image.LANCZOS)
                kwargs['mask_image'] = mask_img
        
            if is_anima:
                if is_inpaint:
                    image = _anima_img2img(pipe, prompt_str, neg_prompt_str, init_image, req.denoising_strength, req.steps, req.cfg_scale, generator, mask_image=mask_img)
                else:
                    image = _anima_img2img(pipe, prompt_str, neg_prompt_str, init_image, req.denoising_strength, req.steps, req.cfg_scale, generator, mask_image=None)
            else:
                if hasattr(req, 'sampler'): set_sampler(pipe, req.sampler, getattr(req, 'schedule', 'Automatic'))
                cn_pipe, cn_kwargs = (None, {})
                if not is_inpaint:
                    cn_pipe, cn_kwargs = _build_controlnet_pipe_and_kwargs(
                        active_pipe,
                        getattr(req, 'controlnet', None),
                        req.width,
                        req.height,
                        warnings,
                        is_img2img=True,
                        fallback_image=init_image,
                    )
                regional_handle = None if is_inpaint else _install_regional_attention(
                    active_pipe,
                    getattr(req, 'regions', None),
                    req.width,
                    req.height,
                    base_ratio=getattr(req, 'regional_base_ratio', 0.25) or 0.25,
                    compel_obj=None,
                    is_pony=is_pony,
                    warnings=warnings,
                    total_steps=req.steps,
                    isolate_self_attn=False,
                )
                try:
                    _set_job_progress(f"Refining image ({req.steps} steps)...")
                    if cn_pipe is not None:
                        kwargs.update(cn_kwargs)
                        _attach_step_callback_if_supported(cn_pipe, kwargs, req.steps, label="Refining")
                        image = _run_controlnet_pipe_vram_safe(cn_pipe, kwargs)
                    else:
                        _attach_step_callback_if_supported(active_pipe, kwargs, req.steps, label="Refining")
                        image = _run_pipe_vram_safe(active_pipe, kwargs)
                finally:
                    _restore_regional_attention(regional_handle)
                    if loaded_adapters:
                        try: active_pipe.delete_adapters(loaded_adapters)
                        except: pass
                    gc.collect()
                    if torch.cuda.is_available():
                        torch.cuda.empty_cache()
        img_id = _cache_server_image(image)
        return {"images": [_encode_image_to_base64(image)], "image_ids": [img_id] if img_id else [], "source": f"Google Colab Cloud GPU ({torch.cuda.get_device_name(0)})", "warnings": warnings}
@app.post("/sdapi/v1/img2img")
async def img2img(req: Img2ImgRequest):
    async def generate_with_keepalive():
        loop = asyncio.get_running_loop()
        task = loop.run_in_executor(_EXECUTOR, _do_img2img, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(generate_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})

_wd_tagger = None
_wd_transform = None
_wd_tags = None
_codeformer_net = None

def _load_wd_tagger():
    global _wd_tagger, _wd_transform, _wd_tags
    if _wd_tagger is not None:
        return
    import csv
    import timm
    from timm.data import resolve_model_data_config, create_transform
    from huggingface_hub import hf_hub_download

    repo_id = "SmilingWolf/wd-vit-tagger-v3"
    print("Loading WD14 Tagger (timm: wd-vit-tagger-v3)...")
    csv_path = hf_hub_download(repo_id=repo_id, filename="selected_tags.csv")
    tags = []
    with open(csv_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            tags.append((row["name"], int(row["category"])))
    _wd_tags = tags

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = timm.create_model(f"hf-hub:{repo_id}", pretrained=True)
    model.eval().to(device)
    data_config = resolve_model_data_config(model)
    _wd_transform = create_transform(**data_config, is_training=False)
    _wd_tagger = model

def _unload_wd_tagger():
    global _wd_tagger, _wd_transform
    if _wd_tagger is not None:
        del _wd_tagger
        _wd_tagger = None
        _wd_transform = None
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

def _run_wd14_tags(image):
    _load_wd_tagger()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    # Pad to white square per SmilingWolf WD14 v3 preprocessing
    rgba = image.convert("RGBA")
    bg = PIL.Image.new("RGBA", rgba.size, (255, 255, 255, 255))
    rgb = PIL.Image.alpha_composite(bg, rgba).convert("RGB")
    max_dim = max(rgb.size)
    square = PIL.Image.new("RGB", (max_dim, max_dim), (255, 255, 255))
    square.paste(rgb, ((max_dim - rgb.width) // 2, (max_dim - rgb.height) // 2))

    tensor = _wd_transform(square).unsqueeze(0)
    # WD14 expects BGR channel order
    tensor = tensor[:, [2, 1, 0], :, :].to(device)
    with torch.inference_mode():
        logits = _wd_tagger(tensor)
        probs = torch.sigmoid(logits)[0].cpu().numpy()

    kaomojis = {"0_0", "(o)_(o)", "+_+", "+_-", "._.", "<o>_<o>", "<|>_<|>", "=_=", ">_<", "3_3", "6_9", ">_o", "@_@", "^_^", "o_o", "u_u", "x_x", "|_|", "||_||"}
    scored = []
    for idx, (name, cat) in enumerate(_wd_tags):
        # Category 0 = general, Category 4 = character (skip rating=9)
        if cat in (0, 4) and probs[idx] >= 0.35:
            clean = name if name in kaomojis else name.replace("_", " ")
            scored.append((float(probs[idx]), clean))
    scored.sort(key=lambda x: x[0], reverse=True)
    return ", ".join(tag for _, tag in scored[:45])

def _run_blip_caption(image):
    _load_clip()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.float32
    inputs = _clip_preprocess(images=image, return_tensors="pt").to(device, dtype)
    with torch.inference_mode():
        out_ids = _clip_model.generate(**inputs, max_new_tokens=75, num_beams=3)
    caption = _clip_preprocess.decode(out_ids[0], skip_special_tokens=True).strip()
    return caption

def _do_interrogate(req: InterrogateRequest):
    image = _decode_base64_image(req.image).convert("RGB")
    mode = (req.model or "deepdanbooru").lower()
    try:
        if mode == "clip":
            caption = _run_blip_caption(image)
            _unload_clip()
        else:
            caption = _run_wd14_tags(image)
            _unload_wd_tagger()
        if not caption:
            return {"error": "No descriptive tags could be extracted from this image."}
        return {"caption": caption}
    except Exception as e:
        import traceback
        print("Interrogate failed:", e, traceback.format_exc())
        _unload_wd_tagger()
        _unload_clip()
        return {"error": f"Image-to-Prompt failed: {e}"}

@app.post("/sdapi/v1/interrogate")
async def interrogate(req: InterrogateRequest):
    async def generate_with_keepalive():
        loop = asyncio.get_running_loop()
        task = loop.run_in_executor(_EXECUTOR, _do_interrogate, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(generate_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})

def _do_upscale(req: UpscaleRequest):
    image = _decode_base64_image(req.image).convert("RGB")
    scale = float(req.upscaling_resize or 2.0)
    chosen = (req.upscaler_name or "R-ESRGAN 4x+").strip()
    if chosen.lower() == "lanczos":
        tw = max(64, int(round(image.width * scale)))
        th = max(64, int(round(image.height * scale)))
        result_image = image.resize((tw, th), PIL.Image.LANCZOS)
        img_id = _cache_server_image(result_image)
        if req.skip_image_return and img_id:
            return {"images": [], "image_ids": [img_id], "source": "Lanczos"}
        return {"images": [_encode_image_to_base64(result_image)], "image_ids": [img_id] if img_id else [], "source": "Lanczos"}
    _load_upscaler(chosen)
    img_bgr = np.array(image)[:, :, ::-1]
    output, _ = _upscaler.enhance(img_bgr, outscale=scale)
    result_image = PIL.Image.fromarray(output[:, :, ::-1])
    _unload_upscaler()
    img_id = _cache_server_image(result_image)
    if req.skip_image_return and img_id:
        return {"images": [], "image_ids": [img_id], "source": chosen}
    return {"images": [_encode_image_to_base64(result_image)], "image_ids": [img_id] if img_id else [], "source": chosen}

@app.post("/sdapi/v1/extra-single-image")
async def upscale(req: UpscaleRequest):
    async def generate_with_keepalive():
        loop = asyncio.get_running_loop()
        task = loop.run_in_executor(_EXECUTOR, _do_upscale, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(generate_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})

def _do_face_fix(req: FaceFixRequest):
    _load_face_restorer()
    image = _decode_base64_image(req.image).convert("RGB")
    img_bgr = np.array(image)[:, :, ::-1]
    weight = float(req.fidelity if req.fidelity is not None else 0.7)
    weight = max(0.0, min(1.0, weight))
    try:
        _, _, output = _face_restorer.enhance(img_bgr, has_aligned=False, only_center_face=False, paste_back=True, weight=weight)
    except TypeError:
        _, _, output = _face_restorer.enhance(img_bgr, has_aligned=False, only_center_face=False, paste_back=True)
    result_image = PIL.Image.fromarray(output[:, :, ::-1])
    if weight < 0.99:
        # Blend lightly for smooth fidelity control even if GFPGAN version ignores weight arg
        result_image = PIL.Image.blend(image, result_image.resize(image.size, PIL.Image.LANCZOS), max(0.25, weight))
    _unload_face_restorer()
    return {"images": [_encode_image_to_base64(result_image)], "source": "GFPGAN"}

def _load_codeformer():
    global _codeformer_net
    if _codeformer_net is not None:
        return
    import basicsr.archs as b_archs
    archs_dir = os.path.dirname(b_archs.__file__)
    for fname in ("vqgan_arch.py", "codeformer_arch.py"):
        dst = os.path.join(archs_dir, fname)
        if not os.path.exists(dst):
            run_cmd(f'wget -q -c "https://raw.githubusercontent.com/sczhou/CodeFormer/master/basicsr/archs/{fname}" -O "{dst}"')

    model_path = "/content/Models/codeformer.pth"
    if not os.path.exists(model_path) or os.path.getsize(model_path) < 1024 * 1024:
        run_cmd(f'wget -q -c "https://github.com/sczhou/CodeFormer/releases/download/v0.1.0/codeformer.pth" -O "{model_path}"')

    from basicsr.archs.codeformer_arch import CodeFormer
    device = "cuda" if torch.cuda.is_available() else "cpu"
    net = CodeFormer(dim_embd=512, codebook_size=1024, n_head=8, n_layers=9, connect_list=["32", "64", "128", "256"]).to(device)
    ckpt = torch.load(model_path, map_location="cpu")
    net.load_state_dict(ckpt["params_ema"] if "params_ema" in ckpt else ckpt)
    net.eval()
    _codeformer_net = net

def _unload_codeformer():
    global _codeformer_net
    if _codeformer_net is not None:
        del _codeformer_net
        _codeformer_net = None
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

def _do_codeformer(req: FaceFixRequest):
    from facexlib.utils.face_restoration_helper import FaceRestoreHelper
    from basicsr.utils import img2tensor, tensor2img
    from torchvision.transforms.functional import normalize

    _load_codeformer()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    image = _decode_base64_image(req.image).convert("RGB")
    img_bgr = np.array(image)[:, :, ::-1]
    fidelity = float(req.fidelity if req.fidelity is not None else 0.7)
    fidelity = max(0.0, min(1.0, fidelity))

    face_helper = FaceRestoreHelper(
        upscale_factor=1,
        face_size=512,
        crop_ratio=(1, 1),
        det_model="retinaface_resnet50",
        save_ext="png",
        use_parse=True,
        device=device,
    )
    face_helper.read_image(img_bgr)
    num_faces = face_helper.get_face_landmarks_5(only_center_face=False, resize=640, eye_dist_threshold=5)
    if num_faces == 0:
        _unload_codeformer()
        return {"images": [_encode_image_to_base64(image)], "source": "CodeFormer", "warnings": ["No face detected by CodeFormer — original image returned unchanged."]}

    face_helper.align_warp_face()
    for cropped_face in face_helper.cropped_faces:
        cropped_face_t = img2tensor(cropped_face / 255.0, bgr2rgb=True, float32=True)
        normalize(cropped_face_t, (0.5, 0.5, 0.5), (0.5, 0.5, 0.5), inplace=True)
        cropped_face_t = cropped_face_t.unsqueeze(0).to(device)
        with torch.inference_mode():
            output = _codeformer_net(cropped_face_t, w=fidelity, adain=True)[0]
            restored_face = tensor2img(output, rgb2bgr=True, min_max=(-1, 1))
        restored_face = restored_face.astype("uint8")
        face_helper.add_restored_face(restored_face)

    face_helper.get_inverse_affine(None)
    restored_bgr = face_helper.paste_faces_to_input_image()
    result_image = PIL.Image.fromarray(restored_bgr[:, :, ::-1])
    del face_helper
    _unload_codeformer()
    return {"images": [_encode_image_to_base64(result_image)], "source": f"CodeFormer (w={fidelity:.2f})"}

def _anima_adetailer(pipe_obj, image, boxes, prompt, neg, steps, cfg, strength=0.4, generator=None, work=768):
    import PIL.Image, PIL.ImageDraw, PIL.ImageFilter
    result = image.copy()
    for x1, y1, x2, y2 in boxes:
        bw, bh = x2 - x1, y2 - y1
        cx1, cy1 = max(0, int(x1 - bw * 0.6)), max(0, int(y1 - bh * 0.6))
        cx2, cy2 = min(image.width, int(x2 + bw * 0.6)), min(image.height, int(y2 + bh * 0.6))
        crop = result.crop((cx1, cy1, cx2, cy2))
        cw, ch = crop.size
        if cw < 16 or ch < 16:
            continue
        s = work / max(cw, ch)
        tw, th = max(64, int(cw * s) // 16 * 16), max(64, int(ch * s) // 16 * 16)

        mask = PIL.Image.new("L", (cw, ch), 0)
        PIL.ImageDraw.Draw(mask).ellipse(
            [max(0, x1 - cx1 - bw * 0.15), max(0, y1 - cy1 - bh * 0.15), min(cw, x2 - cx1 + bw * 0.15), min(ch, y2 - cy1 + bh * 0.15)],
            fill=255,
        )
        mask = mask.filter(PIL.ImageFilter.GaussianBlur(max(4, int(min(bw, bh) * 0.12))))

        out = _anima_img2img(
            pipe_obj, prompt, neg, crop.resize((tw, th), PIL.Image.LANCZOS),
            strength, steps, cfg, generator,
            mask_image=mask.resize((tw, th), PIL.Image.LANCZOS),
        )
        result.paste(out.resize((cw, ch), PIL.Image.LANCZOS), (cx1, cy1), mask)
    return result

ADETAILER_DETECTORS = {
    "face_anime": ("face_yolov8n_v2.pt", "https://huggingface.co/Bingsu/adetailer/resolve/main/face_yolov8n_v2.pt", "detailed face, sharp expressive eyes, masterpiece"),
    "face_real": ("face_yolov8s.pt", "https://huggingface.co/Bingsu/adetailer/resolve/main/face_yolov8s.pt", "highly detailed face, natural skin texture, sharp eyes, photorealistic"),
    "eyes": ("Eyes.pt", "https://huggingface.co/ashllay/YOLO_Models/resolve/main/bbox/Eyes.pt", "detailed luminous eyes, sharp pupils, crisp eyelashes, masterpiece"),
    "hands": ("hand_yolov8n.pt", "https://huggingface.co/Bingsu/adetailer/resolve/main/hand_yolov8n.pt", "detailed natural hands, five well-proportioned fingers, clean anatomy, masterpiece"),
}

def _do_adetailer(req: FaceFixRequest):
    global pipe_inpaint, pipe
    with generation_lock:
        if req.base_model:
            _switch_model_if_needed(req.base_model, req.civitai_api_key, getattr(req, "hf_token", ""))

        is_anima = globals().get("CURRENT_ARCHITECTURE") == "Anima"

        from ultralytics import YOLO
        import PIL.ImageDraw, PIL.ImageFilter

        detector_key = (req.detector or "face_anime").lower()
        fname, url, default_prompt = ADETAILER_DETECTORS.get(detector_key, ADETAILER_DETECTORS["face_anime"])
        model_path = f"/content/Models/{fname}"
        if not os.path.exists(model_path) or os.path.getsize(model_path) < 100 * 1024:
            run_cmd(f'wget -q -c "{url}" -O "{model_path}"')

        image = _decode_base64_image(req.image).convert("RGB")
        yolo_model = YOLO(model_path)
        results = yolo_model(image, conf=0.28, verbose=False)
        boxes = results[0].boxes.xyxy.cpu().numpy() if results and results[0].boxes is not None else []
        del yolo_model

        if len(boxes) == 0:
            # Never silently fall back to GFPGAN (it corrupts anime/hands). Return original cleanly with notice.
            return {
                "images": [_encode_image_to_base64(image)],
                "source": f"ADetailer ({detector_key})",
                "warnings": [f"No target detected for '{detector_key}' — original image returned unchanged."],
            }

        prompt_str = req.prompt.strip() if (req.prompt and req.prompt.strip()) else default_prompt
        if detector_key == "hands":
            neg_prompt_str = "bad hands, extra fingers, fused fingers, missing fingers, mutated hands, blurry, worst quality"
        else:
            neg_prompt_str = "bad anatomy, deformed face, ugly, cross-eyed, asymmetric eyes, blurry, poorly drawn face, worst quality"

        strength = float(req.denoising_strength if req.denoising_strength is not None else 0.4)
        strength = max(0.15, min(0.85, strength))
        seed = int(torch.randint(0, 2**32, (1,)).item())
        generator = torch.Generator("cuda").manual_seed(seed)

        if is_anima:
            result_img = _anima_adetailer(pipe, image, boxes, prompt_str, neg_prompt_str, 20, 5.0, strength=strength, generator=generator, work=768)
            return {"images": [_encode_image_to_base64(result_img)], "source": f"ADetailer Anima ({detector_key})"}

        if "pipe_inpaint" not in globals() or pipe_inpaint is None:
            return {"error": "Active model architecture does not support ADetailer inpainting. Try CodeFormer or GFPGAN instead."}

        # True Crop-and-Paste ADetailer for SDXL / Pony / SD 1.5 (sharp 768px per-region refinement, low VRAM!)
        # If Multi-Character regions were provided, match each detected face/box to its character's prompt!
        valid_face_regions = [
            r for r in (getattr(req, "regions", None) or [])
            if isinstance(r, dict) and str(r.get("prompt", "")).strip()
        ]
        result = image.copy()
        work_res = 768
        with torch.inference_mode():
            for box in boxes[:6]:
                x1, y1, x2, y2 = box
                bw, bh = x2 - x1, y2 - y1
                pad = 0.7 if detector_key in ("eyes", "hands") else 0.6
                cx1 = max(0, int(x1 - bw * pad))
                cy1 = max(0, int(y1 - bh * pad))
                cx2 = min(image.width, int(x2 + bw * pad))
                cy2 = min(image.height, int(y2 + bh * pad))

                crop = result.crop((cx1, cy1, cx2, cy2))
                cw, ch = crop.size
                if cw < 16 or ch < 16:
                    continue

                face_prompt = prompt_str
                if valid_face_regions:
                    fx = ((x1 + x2) * 0.5) / max(1.0, float(image.width))
                    fy = ((y1 + y2) * 0.5) / max(1.0, float(image.height))
                    matched = None
                    best_dist = 1e9
                    for r in valid_face_regions:
                        rx = float(r.get("x", 0.0))
                        ry = float(r.get("y", 0.0))
                        rw = float(r.get("w", 1.0))
                        rh = float(r.get("h", 1.0))
                        inside = (rx <= fx <= rx + rw) and (ry <= fy <= ry + rh)
                        rcx, rcy = rx + rw * 0.5, ry + rh * 0.5
                        dist = (fx - rcx) ** 2 + (fy - rcy) ** 2
                        if inside:
                            if matched is None or not matched[0] or dist < best_dist:
                                matched = (True, str(r.get("prompt", "")).strip())
                                best_dist = dist
                        elif matched is None or (not matched[0] and dist < best_dist):
                            matched = (False, str(r.get("prompt", "")).strip())
                            best_dist = dist
                    if matched and matched[1]:
                        face_prompt = f"{matched[1]}, detailed face, sharp eyes, {prompt_str}"

                scale = work_res / max(cw, ch)
                tw = max(64, int(cw * scale) // 8 * 8)
                th = max(64, int(ch * scale) // 8 * 8)

                mask = PIL.Image.new("L", (cw, ch), 0)
                mx1 = max(0, int(x1 - cx1 - bw * 0.15))
                my1 = max(0, int(y1 - cy1 - bh * 0.15))
                mx2 = min(cw, int(x2 - cx1 + bw * 0.15))
                my2 = min(ch, int(y2 - cy1 + bh * 0.15))
                PIL.ImageDraw.Draw(mask).ellipse([mx1, my1, mx2, my2], fill=255)
                blur_r = max(4, int(min(bw, bh) * 0.12))
                mask = mask.filter(PIL.ImageFilter.GaussianBlur(blur_r))

                crop_resized = crop.resize((tw, th), PIL.Image.LANCZOS)
                mask_resized = mask.resize((tw, th), PIL.Image.LANCZOS)

                out = pipe_inpaint(
                    prompt=face_prompt,
                    negative_prompt=neg_prompt_str,
                    image=crop_resized,
                    mask_image=mask_resized,
                    width=tw,
                    height=th,
                    num_inference_steps=24,
                    guidance_scale=6.5,
                    strength=strength,
                    generator=generator,
                ).images[0]

                result.paste(out.resize((cw, ch), PIL.Image.LANCZOS), (cx1, cy1), mask)

        return {"images": [_encode_image_to_base64(result)], "source": f"ADetailer ({detector_key})"}

@app.post("/sdapi/v1/face-fix")
async def face_fix(req: FaceFixRequest):
    async def generate_with_keepalive():
        loop = asyncio.get_running_loop()
        eng = (req.engine or "GFPGAN").lower()
        if eng == "adetailer":
            target_func = _do_adetailer
        elif eng == "codeformer":
            target_func = _do_codeformer
        else:
            target_func = _do_face_fix
        task = loop.run_in_executor(_EXECUTOR, target_func, req)
        while True:
            done, _ = await asyncio.wait({task}, timeout=5)
            if done:
                break
            yield b" "
        try:
            result = task.result()
        except Exception as e:
            import traceback
            result = {"error": f"{e} | Traceback: {traceback.format_exc()}"}
        yield json.dumps(result).encode('utf-8')
    return StreamingResponse(generate_with_keepalive(), media_type="application/json", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})

class AsyncJobRequest(BaseModel):
    task: str
    payload: dict

def _execute_async_job(job_id: str, task_name: str, payload: dict):
    _JOB_CTX.job_id = job_id
    try:
        _set_job_progress("Starting on GPU...")
        if task_name == "txt2img":
            result = _do_txt2img(Txt2ImgRequest(**payload))
        elif task_name == "img2img":
            result = _do_img2img(Img2ImgRequest(**payload))
        elif task_name == "upscale":
            _set_job_progress("Upscaling image...")
            result = _do_upscale(UpscaleRequest(**payload))
        elif task_name == "facefix":
            req = FaceFixRequest(**payload)
            eng = (req.engine or "GFPGAN").lower()
            _set_job_progress(f"Running Face Fix ({req.engine or 'GFPGAN'})...")
            if eng == "adetailer":
                result = _do_adetailer(req)
            elif eng == "codeformer":
                result = _do_codeformer(req)
            else:
                result = _do_face_fix(req)
        elif task_name == "interrogate":
            _set_job_progress("Extracting image tags...")
            result = _do_interrogate(InterrogateRequest(**payload))
        elif task_name == "controlnet_preprocess":
            result = _do_controlnet_preprocess(ControlNetPreprocessRequest(**payload))
        else:
            raise HTTPException(status_code=400, detail=f"Unknown job task: {task_name}")

        if isinstance(result, dict) and result.get("error"):
            with _JOBS_LOCK:
                if job_id in _JOBS:
                    _JOBS[job_id].update({"status": "error", "error": str(result["error"]), "updated_at": time.time()})
        else:
            with _JOBS_LOCK:
                if job_id in _JOBS:
                    _JOBS[job_id].update({"status": "done", "result": result, "progress": "Complete", "updated_at": time.time()})
    except HTTPException as he:
        with _JOBS_LOCK:
            if job_id in _JOBS:
                _JOBS[job_id].update({"status": "error", "error": str(he.detail), "updated_at": time.time()})
    except Exception as e:
        import traceback
        with _JOBS_LOCK:
            if job_id in _JOBS:
                _JOBS[job_id].update({"status": "error", "error": f"{e} | Traceback: {traceback.format_exc()}", "updated_at": time.time()})
    finally:
        _JOB_CTX.job_id = None
        _prune_old_jobs()

@app.post("/sdapi/v1/jobs")
def submit_async_job(req: AsyncJobRequest):
    import uuid
    _prune_old_jobs()
    job_id = uuid.uuid4().hex[:16]
    now = time.time()
    with _JOBS_LOCK:
        _JOBS[job_id] = {
            "status": "running",
            "progress": "Queued on GPU...",
            "created_at": now,
            "updated_at": now,
            "result": None,
            "error": None,
        }
    _EXECUTOR.submit(_execute_async_job, job_id, req.task, req.payload)
    return {"job_id": job_id, "status": "running"}

@app.get("/sdapi/v1/jobs/{job_id}")
def get_async_job(job_id: str):
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found or expired")
        status = job["status"]
        if status == "running":
            return {
                "job_id": job_id,
                "status": "running",
                "progress": job.get("progress") or "Working...",
                "elapsed_sec": round(time.time() - job.get("created_at", time.time()), 1),
            }
        if status == "error":
            return {
                "job_id": job_id,
                "status": "error",
                "error": job.get("error") or "Unknown backend error",
            }
        return {
            "job_id": job_id,
            "status": "done",
            "result": job.get("result"),
        }

def _wait_for_local_server(port=8000, timeout_sec=15):
    import urllib.request
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.5)
    return False

def _verify_tunnel_url(url, timeout_sec=14, cancel_event=None, proc=None, initial_delay_sec=0.0):
    import urllib.request
    if initial_delay_sec > 0:
        delay_end = time.time() + initial_delay_sec
        while time.time() < delay_end:
            if cancel_event is not None and cancel_event.is_set():
                return False
            if proc is not None and hasattr(proc, "poll") and proc.poll() is not None:
                return False
            time.sleep(0.2)
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if cancel_event is not None and cancel_event.is_set():
            return False
        if proc is not None and hasattr(proc, "poll") and proc.poll() is not None:
            return False
        try:
            req = urllib.request.Request(
                f"{url.rstrip('/')}/",
                headers={
                    "User-Agent": "HappyGen-HealthCheck/2.1",
                    "Bypass-Tunnel-Reminder": "true",
                    "X-Pinggy-No-Screen": "true",
                    "ngrok-skip-browser-warning": "true",
                },
            )
            with urllib.request.urlopen(req, timeout=4) as r:
                body = r.read().decode("utf-8", errors="ignore")
                if r.status == 200 and '"online"' in body:
                    return True
        except Exception:
            time.sleep(1.2)
    return False

def _ensure_cloudflared_binary():
    import shutil, urllib.request
    existing = shutil.which("cloudflared")
    if existing:
        return existing
    local_bin = "/tmp/cloudflared"
    if os.path.isfile(local_bin) and os.access(local_bin, os.X_OK):
        return local_bin
    try:
        from pycloudflared.util import download as _cf_dl
        p = str(_cf_dl())
        if os.path.isfile(p):
            return p
    except Exception:
        pass
    try:
        url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
        urllib.request.urlretrieve(url, local_bin)
        os.chmod(local_bin, 0o755)
        return local_bin
    except Exception:
        return None

def _kill_tunnel_handle(handle):
    if handle is None:
        return
    try:
        if hasattr(handle, "terminate"):
            handle.terminate()
            try:
                handle.wait(timeout=1.5)
            except Exception:
                handle.kill()
        elif hasattr(handle, "public_url"):
            from pyngrok import ngrok
            ngrok.disconnect(handle.public_url)
    except Exception:
        pass

def _spawn_process_and_capture_url(cmd, url_pattern, wait_url_sec=12, cancel_event=None, ready_pattern=None, wait_ready_sec=10):
    ansi_re = re.compile(r"\x1b\[[0-9;]*[a-zA-Z]")
    url_re = re.compile(url_pattern)
    ready_re = re.compile(ready_pattern) if ready_pattern else None
    proc = subprocess.Popen(
        cmd,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    found = {"url": None, "ready": ready_re is None}

    def _drain():
        try:
            for line in proc.stdout:
                clean = ansi_re.sub("", line)
                if found["url"] is None:
                    m = url_re.search(clean)
                    if m:
                        found["url"] = m.group(0).rstrip("/")
                if not found["ready"] and ready_re is not None and ready_re.search(clean):
                    found["ready"] = True
        except Exception:
            pass

    threading.Thread(target=_drain, daemon=True).start()
    deadline = time.time() + wait_url_sec
    while time.time() < deadline:
        if cancel_event is not None and cancel_event.is_set():
            _kill_tunnel_handle(proc)
            return None, None
        if found["url"]:
            break
        if proc.poll() is not None:
            break
        time.sleep(0.15)
    if not found["url"]:
        _kill_tunnel_handle(proc)
        return None, None
    if not found["ready"]:
        ready_deadline = time.time() + wait_ready_sec
        while time.time() < ready_deadline:
            if cancel_event is not None and cancel_event.is_set():
                _kill_tunnel_handle(proc)
                return None, None
            if found["ready"]:
                break
            if proc.poll() is not None:
                _kill_tunnel_handle(proc)
                return None, None
            time.sleep(0.15)
    return found["url"], proc

def _spawn_cloudflared_http2(cf_bin, port=8000, wait_url_sec=16, cancel_event=None):
    # Force --protocol http2 (TCP 443) because Colab/Kaggle networks frequently drop UDP QUIC (7844) -> Error 1033.
    # Wait for "Registered tunnel connection" before probing so Colab's DNS resolver does not negatively cache NXDOMAIN.
    cmd = [cf_bin, "tunnel", "--protocol", "http2", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"]
    return _spawn_process_and_capture_url(
        cmd,
        r"https://[a-z0-9-]+\.trycloudflare\.com",
        wait_url_sec=wait_url_sec,
        cancel_event=cancel_event,
        ready_pattern=r"Registered tunnel connection",
        wait_ready_sec=12,
    )

def _try_ssh_tunnel(name, cmd, url_pattern, verify_timeout=12, cancel_event=None):
    import shutil
    if not shutil.which("ssh"):
        return None, None
    url, proc = _spawn_process_and_capture_url(cmd, url_pattern, wait_url_sec=12, cancel_event=cancel_event)
    if not url:
        return None, None
    if _verify_tunnel_url(url, timeout_sec=verify_timeout, cancel_event=cancel_event, proc=proc):
        return url, proc
    _kill_tunnel_handle(proc)
    return None, None

def _try_localhost_run(port=8000, cancel_event=None):
    cmd = [
        "ssh",
        "-o", "StrictHostKeyChecking=no",
        "-o", "UserKnownHostsFile=/dev/null",
        "-o", "ServerAliveInterval=15",
        "-o", "ServerAliveCountMax=3",
        "-o", "TCPKeepAlive=yes",
        "-o", "ConnectTimeout=8",
        "-o", "ExitOnForwardFailure=yes",
        "-T",
        "-R", f"80:127.0.0.1:{port}",
        "nokey@localhost.run",
    ]
    return _try_ssh_tunnel("localhost.run", cmd, r"https://[a-zA-Z0-9-]+\.(?:lhr\.life|localhost\.run)", verify_timeout=12, cancel_event=cancel_event)

def _try_pinggy(port=8000, cancel_event=None):
    # Uses TCP port 443 so strict firewalls never block it; free sessions last 60 min.
    cmd = [
        "ssh",
        "-p", "443",
        "-o", "StrictHostKeyChecking=no",
        "-o", "UserKnownHostsFile=/dev/null",
        "-o", "ServerAliveInterval=15",
        "-o", "ServerAliveCountMax=3",
        "-o", "TCPKeepAlive=yes",
        "-o", "ConnectTimeout=8",
        "-o", "ExitOnForwardFailure=yes",
        "-T",
        "-R0:127.0.0.1:" + str(port),
        "a.pinggy.io",
    ]
    return _try_ssh_tunnel("Pinggy", cmd, r"https://[a-zA-Z0-9.-]+\.pinggy\.(?:link|io|online)", verify_timeout=12, cancel_event=cancel_event)

def _try_ngrok(port=8000, cancel_event=None):
    token = os.environ.get("NGROK_AUTHTOKEN", "").strip()
    if not token:
        return None, None
    try:
        try:
            from pyngrok import ngrok
        except ImportError:
            print("Installing pyngrok...", flush=True)
            subprocess.run(["pip", "install", "-q", "pyngrok"], check=True)
            from pyngrok import ngrok
        ngrok.set_auth_token(token)
        tunnel = ngrok.connect(port, "http")
        url = tunnel.public_url.replace("http://", "https://")
        if _verify_tunnel_url(url, timeout_sec=14, cancel_event=cancel_event):
            return url, tunnel
        _kill_tunnel_handle(tunnel)
    except Exception as e:
        print(f"⚠️ ngrok failed: {e}", flush=True)
    return None, None

def _try_localtunnel(port=8000, cancel_event=None):
    if os.system("command -v lt >/dev/null 2>&1") != 0:
        os.system("npm install -g localtunnel > /dev/null 2>&1")
    if cancel_event is not None and cancel_event.is_set():
        return None, None
    url, proc = _spawn_process_and_capture_url(
        ["lt", "--port", str(port)],
        r"https://[a-zA-Z0-9-]+\.loca\.lt",
        wait_url_sec=12,
        cancel_event=cancel_event,
    )
    if not url:
        return None, None
    if _verify_tunnel_url(url, timeout_sec=12, cancel_event=cancel_event, proc=proc):
        return url, proc
    _kill_tunnel_handle(proc)
    return None, None

def _try_cloudflare(port=8000, cancel_event=None):
    cf_bin = _ensure_cloudflared_binary()
    if not cf_bin:
        return None, None
    url, proc = _spawn_cloudflared_http2(cf_bin, port=port, wait_url_sec=16, cancel_event=cancel_event)
    if not url:
        return None, None
    # Brief 2.5s DNS propagation grace after edge registration prevents Colab NXDOMAIN negative caching
    if _verify_tunnel_url(url, timeout_sec=24, cancel_event=cancel_event, proc=proc, initial_delay_sec=2.5):
        return url, proc
    _kill_tunnel_handle(proc)
    return None, None

def _race_tunnels(providers, port=8000):
    # Race multiple tunnel providers in parallel; first verified URL wins and cancels the rest.
    winner_event = threading.Event()
    lock = threading.Lock()
    winner = {"name": None, "url": None, "handle": None}
    threads = []

    def _runner(name, fn):
        try:
            url, handle = fn(port=port, cancel_event=winner_event)
            if not url:
                return
            won = False
            with lock:
                if not winner_event.is_set():
                    winner["name"] = name
                    winner["url"] = url
                    winner["handle"] = handle
                    winner_event.set()
                    won = True
            if not won:
                _kill_tunnel_handle(handle)
        except Exception:
            pass

    for name, fn in providers:
        t = threading.Thread(target=_runner, args=(name, fn), daemon=True)
        t.start()
        threads.append(t)

    # Return as soon as a winner is found OR all racers finish
    while not winner_event.is_set() and any(t.is_alive() for t in threads):
        winner_event.wait(timeout=0.15)

    if winner["url"]:
        print(f"✅ Tunnel online via {winner['name']}!", flush=True)
        print(f"\n🎉 COPY THIS URL: {winner['url']}\n", flush=True)
        if ".loca.lt" in winner["url"]:
            try:
                ip = requests.get("https://ipv4.icanhazip.com/", timeout=4).text.strip()
                print(f"🔑 LocalTunnel Password (Colab IP): {ip}", flush=True)
            except Exception:
                print("Go to https://ipv4.icanhazip.com/ if LocalTunnel asks for a password.", flush=True)
        return winner["url"], winner["handle"]
    return None, None

def _start_verified_tunnel(port=8000):
    provider = os.environ.get("HAPPYGEN_TUNNEL", "auto").strip().lower()
    os.system("pkill -f cloudflared 2>/dev/null; pkill -f 'lt --port' 2>/dev/null")

    explicit_map = {
        "cloudflare": [("Cloudflare", _try_cloudflare)],
        "localhost.run": [("localhost.run", _try_localhost_run)],
        "lhr": [("localhost.run", _try_localhost_run)],
        "pinggy": [("Pinggy", _try_pinggy)],
        "localtunnel": [("LocalTunnel", _try_localtunnel)],
        "ngrok": [("ngrok", _try_ngrok)],
    }

    if provider in explicit_map:
        name, fn = explicit_map[provider][0]
        print(f"Starting {name} tunnel...", flush=True)
        url, handle = _race_tunnels([(name, fn)], port=port)
        if url:
            return url, handle
        raise RuntimeError(f"{name} tunnel failed to connect. Switch tunnel_provider to 'auto' to use parallel fallback.")

    if os.environ.get("NGROK_AUTHTOKEN", "").strip():
        print("Starting ngrok tunnel...", flush=True)
        url, handle = _race_tunnels([("ngrok", _try_ngrok)], port=port)
        if url:
            return url, handle

    # Wave 1 (Parallel, ~3-6s): Race zero-splash, unlimited-session providers simultaneously
    print("🚀 Launching fast tunnels in parallel (Cloudflare + localhost.run)...", flush=True)
    url, handle = _race_tunnels([
        ("Cloudflare", _try_cloudflare),
        ("localhost.run", _try_localhost_run),
    ], port=port)
    if url:
        return url, handle

    # Wave 2: Pinggy over TCP port 443 (firewall-friendly and far more stable than legacy SSH relays)
    print("⚠️ Wave 1 unavailable — connecting via Pinggy (port 443)...", flush=True)
    url, handle = _race_tunnels([
        ("Pinggy (port 443)", _try_pinggy),
    ], port=port)
    if url:
        return url, handle

    # Wave 3 (Last resort): Retry Cloudflare alongside LocalTunnel (Serveo permanently disabled due to frequent silent drops)
    print("⚠️ Wave 2 unavailable — retrying Cloudflare + LocalTunnel...", flush=True)
    url, handle = _race_tunnels([
        ("Cloudflare (retry)", _try_cloudflare),
        ("LocalTunnel", _try_localtunnel),
    ], port=port)
    if url:
        return url, handle

    raise RuntimeError(
        "All tunnel providers failed (Cloudflare, localhost.run, Pinggy, LocalTunnel). "
        "Tip: Paste a free NGROK_AUTHTOKEN in Cell 4 (from https://dashboard.ngrok.com/get-started/your-authtoken) for instant 99.9% reliable tunnels."
    )

threading.Thread(target=lambda: uvicorn.run(app, host="0.0.0.0", port=8000, log_level="warning"), daemon=True).start()
_wait_for_local_server(8000, timeout_sec=15)
_active_tunnel_url, _active_tunnel_handle = _start_verified_tunnel(port=8000)

# Keep server and tunnel alive (auto-relaunch tunnel if subprocess exits or goes unreachable)
_tunnel_fail_streak = 0
while True:
    time.sleep(45)
    try:
        proc_dead = hasattr(_active_tunnel_handle, "poll") and _active_tunnel_handle.poll() is not None
        if proc_dead:
            _tunnel_fail_streak = 3
        elif _verify_tunnel_url(_active_tunnel_url, timeout_sec=10, proc=_active_tunnel_handle):
            _tunnel_fail_streak = 0
        else:
            _tunnel_fail_streak += 1
    except Exception:
        _tunnel_fail_streak += 1

    if _tunnel_fail_streak >= 3:
        print("\n⚠️ Active tunnel disconnected — automatically launching a fresh tunnel (GPU model stays loaded)...", flush=True)
        _kill_tunnel_handle(_active_tunnel_handle)
        try:
            _active_tunnel_url, _active_tunnel_handle = _start_verified_tunnel(port=8000)
            _tunnel_fail_streak = 0
        except Exception as _re_err:
            print(f"⚠️ Tunnel auto-reconnect failed: {_re_err}", flush=True)
