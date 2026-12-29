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
      "First determine whether this image is (A) a REALISTIC PHOTOGRAPH / live-action photo, or (B) ANIME / MANGA / 2D ILLUSTRATION / stylized artwork. Output ONLY the final prompt text with NO labels, NO preamble, and NO conversational text.\n\n" +
      "If (A) REALISTIC PHOTOGRAPH: " + REALISTIC_INSTRUCTION + "\n\n" +
      "If (B) ANIME / MANGA / 2D ILLUSTRATION: " + ANIME_INSTRUCTION;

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
    
    // We want a model that supports generateContent. Preference: 3.6-flash (current), then older versions.
    let selectedModel = null;
    const modelPreferences = [
      'models/gemini-3.6-flash', 
      'models/gemini-3.5-flash',
      'models/gemini-2.5-flash',
      'models/gemini-1.5-flash'
    ];
    
    for (const pref of modelPreferences) {
      const match = availableModels.find(m => m.name === pref && m.supportedGenerationMethods?.includes('generateContent'));
      if (match) {
        selectedModel = match.name;
        break;
      }
    }
    
    // Fallback: just find the NEWEST model that has "gemini" and "flash", and supports generateContent
    if (!selectedModel) {
      const fallback = availableModels
        .filter(m => m.name.includes('gemini') && m.name.includes('flash') && m.supportedGenerationMethods?.includes('generateContent'))
        .sort((a, b) => b.name.localeCompare(a.name))[0]; // Try to get the highest version number
        
      if (fallback) {
        selectedModel = fallback.name;
      } else {
        // Last resort: literally anything with gemini
        const lastResort = availableModels.find(m => m.name.includes('gemini') && m.supportedGenerationMethods?.includes('generateContent'));
        if (lastResort) {
          selectedModel = lastResort.name;
        } else {
          return res.status(500).json({ error: 'Your API Key does not have access to any Gemini vision models for generateContent.' });
        }
      }
    }

    // 2. Forward to Google Gemini API using the dynamically discovered model
    const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${selectedModel}:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    const data = await geminiRes.json();
    
    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({ error: data.error?.message || 'Error from Gemini API' });
    }
    
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return res.status(500).json({ error: 'No caption returned from Gemini.' });
    }

    // Normalize any accidental A1111 colon weights "(tag:1.2)" to HappyGen Studio Compel syntax "(tag)1.2"
    // (or strip weights cleanly in explicit realistic mode)
    const A1111_WEIGHT_RE = /\(([^():]+?)\s*:\s*((?:0\.\d+|[12](?:\.\d+)?))\)/g;
    let normalizedCaption = text.trim();
    if (normalizedStyle === 'realistic') {
      normalizedCaption = normalizedCaption
        .replace(A1111_WEIGHT_RE, (_, inner) => inner.trim())
        .replace(/\(([^()]+?)\)(?:[+-]+|(?:0\.\d+|[12](?:\.\d+)?))/g, (_, inner) => inner.trim());
    } else {
      normalizedCaption = normalizedCaption.replace(
        A1111_WEIGHT_RE,
        (_, inner, weight) => `(${inner.trim()})${weight}`
      );
    }

    return res.status(200).json({ caption: normalizedCaption });
  } catch (err) {
    console.error('Vercel Gemini Proxy Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
