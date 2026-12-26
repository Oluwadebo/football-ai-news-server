// src/services/articleGenerator.js
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const { FOOTBALL_IMAGE_FALLBACK } = require("../config/articleImages");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const imageGenAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const imageModel = process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-3";

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function generateFullArticle(rawItem) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const prompt = `
You are a professional football journalist. Write in an engaging, dramatic style like Fabrizio Romano or Sky Sports.

RAW TITLE: ${rawItem.title}
RAW CONTENT: ${rawItem.content}
SOURCE: ${rawItem.source}
SCORE: ${rawItem.score}

Return valid JSON only:
{
  "title": "Punchy headline",
  "summary": "2-sentence engaging hook",
  "content": "Full 600-900 word article with varied sentence length",
  "tags": ["tag1", "tag2", "tag3"],
  "eventType": "transfer|match|club|rumors"
}
`;

  try {
    const result = await model.generateContent(prompt);
    const text = await result.response.text();
    const json = JSON.parse(text.replace(/```json|```/g, "").trim());
    return json;
  } catch (err) {
    console.error("Gemini generation failed:", err.message);

    const text = (rawItem.title + " " + (rawItem.content || "")).toLowerCase();
    let eventType = "club";

    if (
      text.includes("transfer") ||
      text.includes("sign") ||
      text.includes("deal")
    )
      eventType = "transfer";
    else if (
      text.includes("goal") ||
      text.includes("win") ||
      text.includes("match") ||
      text.includes("vs")
    )
      eventType = "match";

    return {
      title: rawItem.title,
      summary:
        rawItem.content?.slice(0, 150) + "..." ||
        "Strategic analysis in progress.",
      content:
        (rawItem.content || "") +
        "\n\n[PROCESSED BY PITCHPULSE AGENT]: Deep tactical analysis currently being updated based on real-time data feeds.",
      tags: ["LATEST", "TACTICAL", "PITCHPULSE"],
      eventType,
    };
  }
}

async function generateAndUploadImage(title, eventType) {
  try {
    const interaction = await imageGenAI.interactions.create({
      model: imageModel,
      input: generateImagePrompt(title, eventType),
    });
    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error("Gemini returned no generated image data");
    }

    const buffer = Buffer.from(imageData, "base64");
    const imageUrl = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: "football-news",
          resource_type: "image",
          transformation: [
            { width: 1200, height: 675, crop: "fill" },
            { quality: "auto", fetch_format: "auto" },
          ],
        },
        (error, result) => {
          if (error) reject(error);
          else if (result?.secure_url) resolve(result.secure_url);
          else reject(new Error("Cloudinary returned no image URL"));
        },
      );
      uploadStream.end(buffer);
    });

    console.log(
      `✅ Generated and uploaded image for: ${title.substring(0, 50)}...`,
    );
    return imageUrl;
  } catch (err) {
    console.error(
      `❌ Gemini image generation or Cloudinary upload failed (${imageModel}):`,
      err.message,
    );
    return FOOTBALL_IMAGE_FALLBACK;
  }
}

// function generateImagePrompt(title, eventType) {
//   let base =
//     "professional football news graphic, dramatic sports photography, cinematic lighting, high quality";

//   if (eventType === "transfer")
//     base =
//       "football player signing contract, dramatic transfer news, club colors, stadium background";
//   else if (eventType === "match")
//     base =
//       "intense football match action, players competing, stadium crowd, dramatic sports moment";
//   else if (eventType === "club")
//     base =
//       "football club logo and players, modern club news graphic, team colors, professional";

//   const cleanTitle = title.split(" ").slice(0, 8).join(" "); // Only use the first 8 words
//   return `${base}, related to: ${cleanTitle}, vibrant colors, dynamic composition, sports journalism style, 16:9 aspect ratio`;
// }
function generateImagePrompt(title, eventType) {
  const scenes = {
    transfer: "a football transfer story, with a player arriving at a stadium",
    match: "a live football match with players competing for the ball",
    club: "football players training or celebrating at their club stadium",
    rumors: "a dramatic but realistic football transfer-news scene",
  };
  const story = String(title || "football news").trim().slice(0, 200);
  const scene =
    scenes[eventType] || "a football match at a professional stadium";

  return `Create a realistic editorial sports photograph for this football news story: "${story}". Show ${scene}. The image must clearly depict association football and be relevant to the headline. Wide 16:9 composition, natural stadium lighting, professional sports photography. Do not show unrelated subjects, text, badges, team logos, or watermarks.`;
}

module.exports = {
  generateFullArticle,
  generateAndUploadImage,
  generateImagePrompt,
};
