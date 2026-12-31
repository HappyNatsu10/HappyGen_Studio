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
      "Analyze this image thoroughly and write an ultra-detailed Stable Diffusion text-to-image prompt in booru-style tag format. " +
      "Output ONLY a single continuous string of 40 to 60 highly specific comma-separated tags with absolutely NO conversational text, NO markdown, and NO preamble. " +
      "If you are highly confident that the image depicts a specific known character from anime, manga, video games, or pop culture, identify them by their name and franchise as the first tags (e.g., '(1girl)1.2, (Hatsune Miku)1.3, (Vocaloid)1.1'). If you are not confident, do NOT guess a character name; describe their appearance directly (e.g., '1girl, solo'). " +
      "Use HappyGen Studio Compel weighting syntax with NO colon — e.g. (tag)1.2, (tag)1.3, or (tag)+ (NEVER A1111 colon syntax like (tag:1.2)) — ONLY on the 3 to 5 most important core subjects, keeping numeric weights between 1.1 and 1.35. DO NOT weight every tag. " +
      "Do NOT be brief or generic — capture every visible micro-detail: " +
      "(1) shot framing, camera angle, and composition; " +
      "(2) hair color, length, parting, bangs, loose strands, and hair sheen/accessories; " +
      "(3) eye color, gaze direction, eye highlights, eyebrows, blush, and exact mouth/facial expression; " +
      "(4) exact body proportions, posture, head tilt, and specific left/right arm & hand placement; " +
      "(5) every garment layer, neckline, fabric trim, lace, buttons, jewelry, hosiery, and footwear; " +
      "(6) exact art style and rendering technique (e.g., 2.5D semi-realistic anime, cel shading, clean black lineart, glossy painterly highlights, manga screentone); " +
      "(7) lighting direction, rim light, color palette, atmosphere, and complete background architecture/props. " +
      "Always end the prompt with these exact quality tags: '(masterpiece)1.2, (best quality)1.2, (highly detailed)1.1, intricate details, sharp focus'.";

    const REALISTIC_INSTRUCTION =
      "Analyze this image thoroughly and write an ultra-detailed, studio-grade photorealistic text-to-image prompt optimized for realistic SDXL / Flux / RealVisXL / HelloWorld XL / Juggernaut checkpoints. " +
      "Output ONLY the final prompt as rich, vivid, multi-word comma-separated photography phrases totaling roughly 95 to 150 words — NEVER write short clipped 2-word fragments. " +
      "Output NO conversational text, NO markdown, NO booru tags (NEVER use '1girl', '1boy', 'solo', 'score_9', 'clean line art', or 'masterpiece'), and NO numeric or parentheses weights like '(tag:1.2)' or '(tag)1.2'. " +
      "Write in rich natural-language photography phrasing (e.g., 'warm glowing natural skin texture with subtle sheen on cheekbones and nose, soft natural makeup with glossy lips, loose layered strands framing the face, gentle catchlights in eyes'). " +
      "Capture EVERY visible micro-detail across all 8 areas: " +
      "(1) exact camera framing, shot type, and angle (e.g., close-up studio portrait photograph, candid medium shot, eye-level); " +
      "(2) subject's apparent age range, ethnicity/facial features, eye color/shape, gaze direction, crinkled eye corners or eyebrow tilt, and exact mouth/teeth/lip expression; " +
      "(3) skin texture, pores, natural sheen/highlights, blush, and makeup finish (glossy/matte lips, eyeliner, eyelashes); " +
      "(4) hairstyle, exact hair color/luster, parting, layers, volume, and loose strands framing the face or shoulders; " +
      "(5) exact body posture, shoulder angle, head tilt, and specific left/right hand placement if visible; " +
      "(6) every clothing garment, neckline cut, color, fabric texture/drape, fit, footwear, and small jewelry/accessories (chains, earrings, rings, watches); " +
      "(7) complete background environment, backdrop color/gradient/texture, and every visible prop; " +
      "(8) lighting setup, direction, warmth/color tone, eye catchlights, lens look, and depth of field. " +
      "End naturally with matching camera & realism cues (adapt to the actual scene — e.g., studio vs outdoor candid), such as: 'shallow depth of field, shot on 85mm f/1.8 lens, crisp focus on eyes and face, raw photo, sharp focus'.";

    const AUTO_INSTRUCTION =
      "Classify this image into EXACTLY ONE category and write an ultra-detailed, matching Stable Diffusion prompt.\n" +
      "- Choose `realistic` ONLY if the image looks like a real-life photograph, photorealistic portrait, candid camera photo, or live-action film still with real human skin/lighting.\n" +
      "- Choose `anime` if the image is anime, manga, 2D illustration, 2.5D semi-realistic anime art, cel-shaded artwork, cartoon, comic, or stylized digital painting.\n\n" +
      "Respond in EXACTLY this two-line plain-text format (no markdown, no code fences, no extra commentary):\n" +
      "STYLE: realistic OR anime\n" +
      "PROMPT: <single continuous rich comma-separated prompt>\n\n" +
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
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 8192
      },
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
        // Keep Gemini 2.5 / 3.x thinking models fast and prevent thinking tokens from starving output
        const modelPayload = {
          ...payload,
          generationConfig: { ...payload.generationConfig },
        };
        if (/gemini-2\.5/i.test(modelName)) {
          modelPayload.generationConfig.thinkingConfig = { thinkingBudget: 0 };
        } else if (/gemini-3/i.test(modelName)) {
          modelPayload.generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
        }

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(modelPayload),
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
