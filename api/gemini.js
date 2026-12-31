export default async function handler(req, res) {
  // 1. Enable CORS for the mobile app/web app
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  // Handle OPTIONS request for CORS preflight
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // 2. Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // 3. Ensure API Key exists in Vercel Environment Variables
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the Vercel server.' });
  }

  try {
    const { sourceImage, style = 'auto' } = req.body;
    if (!sourceImage) {
      return res.status(400).json({ error: 'Missing sourceImage in request body.' });
    }

    // Extract base64 and mimetype
    const base64Image = sourceImage.split(',')[1] || sourceImage;
    const mimeType = sourceImage.includes(';') ? sourceImage.split(';')[0].split(':')[1] : 'image/png';

    const ANIME_INSTRUCTION =
      "Analyze this image and write a highly detailed text-to-image prompt in a booru-style tag format. Output ONLY a continuous string of comma-separated tags (at least 30-40 tags), with absolutely no conversational text. If you are highly confident that the image depicts a specific known character from anime, manga, video games, or pop culture, identify them by their name and franchise as the first tags (e.g., '(1girl)1.2, (Hatsune Miku)1.3, (Vocaloid)1.1'). If you are not confident, do NOT guess the character name; simply use tags to describe their appearance (e.g. '1girl, solo'). Use HappyGen Studio Compel weighting syntax with NO colon — e.g. (tag)1.2, (tag)1.3, or (tag)+ (NEVER A1111 colon syntax like (tag:1.2)) — ONLY on the 3 to 5 most important core subjects, keeping numeric weights between 1.1 and 1.35. DO NOT apply weights to every single tag. Exhaustively describe the character's physical features, specific clothing items, accessories, pose, facial expression, background environment, lighting, and art style. Always end the prompt with these exact emphasized quality tags: '(masterpiece)1.2, (best quality)1.2, (highly detailed)1.1, intricate details, sharp focus'.";

    const REALISTIC_INSTRUCTION =
      "Analyze this image and write a highly detailed photorealistic text-to-image prompt suitable for realistic SDXL / Flux / RealVisXL / Juggernaut checkpoints. Output ONLY the prompt as clean, comma-separated descriptive photography phrases with absolutely NO conversational text, NO markdown, NO booru tags (do NOT use '1girl', '1boy', 'solo', 'score_9', 'clean line art', or 'masterpiece'), NO A1111 colon weights like '(tag:1.3)', and NO heavy numeric weights like '(tag)1.3'. Exhaustively describe: (1) camera framing and angle (e.g., medium shot, full-body candid photograph, eye-level), (2) the subject's apparent age range, ethnicity/features, hairstyle, hair color, eye gaze, and facial expression, (3) exact body posture and specific left/right hand placement, (4) every clothing garment, fabric texture, fit, footwear, and accessory, (5) the complete background environment and props, and (6) lighting direction, color tone, lens look, and depth of field. Always end with realistic photography cues such as: 'natural skin texture, candid lighting, shallow depth of field, shot on 85mm f/1.8 lens, subtle film grain, raw photo, sharp focus'.";

    const AUTO_INSTRUCTION =
      "Classify this image into EXACTLY ONE category and write the matching Stable Diffusion prompt.\n" +
      "- Choose `realistic` ONLY if the image looks like a real-life photograph, photorealistic portrait, candid camera photo, or live-action film still with real human skin/lighting.\n" +
      "- Choose `anime` if the image is anime, manga, 2D illustration, 2.5D semi-realistic anime art, cel-shaded artwork, cartoon, comic, or stylized digital painting.\n\n" +
      "Respond in EXACTLY this two-line plain-text format (no markdown, no code fences, no extra commentary):\n" +
      "STYLE: realistic OR anime\n" +
      "PROMPT: <single continuous comma-separated prompt>\n\n" +
      "Rules when STYLE is realistic: " + REALISTIC_INSTRUCTION + "\n\n" +
      "Rules when STYLE is anime: " + ANIME_INSTRUCTION;

    const normalizedStyle = String(style || 'auto').toLowerCase();
    const instructionText =
      normalizedStyle === 'realistic'
        ? REALISTIC_INSTRUCTION
        : normalizedStyle === 'anime'
          ? ANIME_INSTRUCTION
          : AUTO_INSTRUCTION;
    
    const payload = {
      contents: [{
        parts: [
          { text: instructionText },
          { inlineData: { mimeType, data: base64Image } }
        ]
      }],
      safetySettings: [
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
      ]
    };

    // 1. Discover available models dynamically
    const modelsRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`);
    const modelsData = await modelsRes.json();
    
    if (!modelsRes.ok) {
      return res.status(modelsRes.status).json({ error: `API Key Error: ${modelsData.error?.message || 'Invalid API Key'}` });
    }

    const availableModels = modelsData.models || [];

    // Filter out non-vision / specialized models (embedding, tts, imagen, audio-only, robotics, computer-use)
    const isVisionCandidate = (m) => {
      const name = String(m?.name || '').toLowerCase();
      if (!name.includes('gemini')) return false;
      if (!m?.supportedGenerationMethods?.includes('generateContent')) return false;
      if (/(embedding|aqa|tts|imagen|veo|robotics|computer-use|image-generation|deep-research|audio)/i.test(name)) {
        return false;
      }
      return true;
    };

    const validModels = availableModels.filter(isVisionCandidate);
    const validNameSet = new Set(validModels.map((m) => m.name));

    // Build an ordered fallback cascade prioritizing active free-tier vision Flash models
    // (Gemini 3.x / 2.5 Flash & Flash-Lite) BEFORE legacy 2.0/1.5/Pro models
    const extraFlash = validModels
      .filter((m) => m.name.includes('flash') && !/gemini-(1\.|2\.0)/i.test(m.name))
      .sort((a, b) => b.name.localeCompare(a.name))
      .map((m) => m.name);

    const modelPreferences = [
      'models/gemini-2.5-flash',
      'models/gemini-2.5-flash-lite',
      'models/gemini-3-flash-preview',
      'models/gemini-3.1-flash-lite-preview',
      ...extraFlash,
      'models/gemini-2.0-flash',
      'models/gemini-2.0-flash-lite',
      'models/gemini-1.5-flash',
    ];

    const candidateQueue = [];
    for (const pref of modelPreferences) {
      if (validNameSet.has(pref) && !candidateQueue.includes(pref)) {
        candidateQueue.push(pref);
      }
    }
    const extraOther = validModels
      .filter((m) => !candidateQueue.includes(m.name))
      .sort((a, b) => b.name.localeCompare(a.name))
      .map((m) => m.name);

    const modelsToTry = [...candidateQueue, ...extraOther].slice(0, 8);
    if (modelsToTry.length === 0) {
      return res.status(500).json({ error: 'Your API Key does not have access to any Gemini vision models for generateContent.' });
    }

    // 2. Forward to Google Gemini API with automatic fallback on 503/429/500/404 or empty output
    let text = null;
    let usedModel = null;
    let lastStatus = 500;
    let lastErrorMsg = 'Error from Gemini API';
    const triedErrors = [];

    for (const modelName of modelsToTry) {
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );

        const data = await geminiRes.json().catch(() => ({}));
        if (!geminiRes.ok) {
          lastStatus = geminiRes.status;
          lastErrorMsg = data.error?.message || `Gemini API returned HTTP ${geminiRes.status}`;
          triedErrors.push(`${modelName.replace('models/', '')}:${geminiRes.status}`);
          // Retry next model on transient overload, rate-limit, server error, or unsupported model
          if ([400, 404, 429, 500, 502, 503, 504].includes(geminiRes.status)) {
            console.warn(`[VLM] ${modelName} failed (${geminiRes.status}): ${lastErrorMsg} — trying next model...`);
            continue;
          }
          return res.status(geminiRes.status).json({ error: lastErrorMsg });
        }

        const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText && candidateText.trim()) {
          text = candidateText;
          usedModel = modelName;
          break;
        }
        lastErrorMsg = 'No caption returned from Gemini.';
        triedErrors.push(`${modelName.replace('models/', '')}:empty`);
      } catch (fetchErr) {
        lastErrorMsg = fetchErr?.message || 'Network error calling Gemini API';
        triedErrors.push(`${modelName.replace('models/', '')}:net`);
        console.warn(`[VLM] ${modelName} network error: ${lastErrorMsg} — trying next model...`);
      }
    }

    if (!text) {
      return res.status(lastStatus || 503).json({
        error: lastErrorMsg,
        tried: triedErrors,
      });
    }

    // Parse STYLE:/PROMPT: when in auto mode, strip any accidental markdown fences
    let rawCaption = text.trim().replace(/^```(?:\w+)?\s*/i, '').replace(/\s*```$/i, '').trim();
    let detectedStyle = normalizedStyle === 'realistic' ? 'realistic' : normalizedStyle === 'anime' ? 'anime' : null;

    if (normalizedStyle === 'auto') {
      const styleMatch = rawCaption.match(/^\*{0,2}STYLE\*{0,2}\s*:\s*\*{0,2}(realistic|anime|photo|photograph|illustration)\*{0,2}/im);
      if (styleMatch) {
        const token = styleMatch[1].toLowerCase();
        detectedStyle = (token === 'realistic' || token === 'photo' || token === 'photograph') ? 'realistic' : 'anime';
      }
      const promptMatch = rawCaption.match(/\*{0,2}PROMPT\*{0,2}\s*:\s*([\s\S]+)$/i);
      if (promptMatch) {
        rawCaption = promptMatch[1].trim();
      } else {
        rawCaption = rawCaption.replace(/^\*{0,2}STYLE\*{0,2}\s*:[^\n]*\n+/i, '').trim();
      }
      if (!detectedStyle) {
        detectedStyle = /\b(?:1girl|1boy|masterpiece|best quality|score_9|anime style)\b/i.test(rawCaption)
          ? 'anime'
          : 'realistic';
      }
    }

    // Normalize any accidental A1111 colon weights "(tag:1.2)" to HappyGen Studio Compel syntax "(tag)1.2"
    // (or strip weights cleanly when realistic)
    const A1111_WEIGHT_RE = /\(([^():]+?)\s*:\s*((?:0\.\d+|[12](?:\.\d+)?))\)/g;
    let normalizedCaption = rawCaption.replace(/^["'`]+|["'`]+$/g, '').trim();
    if (detectedStyle === 'realistic') {
      normalizedCaption = normalizedCaption
        .replace(A1111_WEIGHT_RE, (_, inner) => inner.trim())
        .replace(/\(([^()]+?)\)(?:[+-]+|(?:0\.\d+|[12](?:\.\d+)?))/g, (_, inner) => inner.trim());
    } else {
      normalizedCaption = normalizedCaption.replace(
        A1111_WEIGHT_RE,
        (_, inner, weight) => `(${inner.trim()})${weight}`
      );
    }

    return res.status(200).json({ caption: normalizedCaption, detectedStyle, model: usedModel });
  } catch (err) {
    console.error('Vercel Gemini Proxy Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
