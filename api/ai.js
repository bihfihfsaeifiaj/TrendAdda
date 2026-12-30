
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "POST requests only"
    });
  }

  const prompt = req.body?.prompt;

  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 2000
  ) {
    return res.status(400).json({
      error: "Enter a prompt of up to 2000 characters."
    });
  }

  const apiKey = process.env.AI_GATEWAY_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "AI Gateway key is not configured."
    });
  }

  try {
    const response = await fetch(
      "https://ai-gateway.vercel.sh/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: process.env.AI_GATEWAY_MODEL || "openai/gpt-6-astra",
          messages: [
            {
              role: "system",
              content:
                "You are TrendAdda AI, a trend research and original content assistant. Help with fashion, hairstyles, dance, music, entertainment and social media. Generate original Reel ideas, scripts and captions. Never claim to have live trend data unless verified data is provided. Never recommend copying videos without permission."
            },
            {
              role: "user",
              content: prompt
            }
          ],
          max_tokens: 500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: data.error?.message || "AI provider request failed."
      });
    }

    return res.status(200).json({
      success: true,
      text: data.choices?.[0]?.message?.content || ""
    });

  } catch (error) {
    return res.status(500).json({
      error: "AI service temporarily unavailable."
    });
  }
};
