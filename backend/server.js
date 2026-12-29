const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");
const UPLOADS_DIR = path.join(FRONTEND_DIR, "assets", "uploads");
const DATA_FILE = path.join(__dirname, "data.json");

function saveUploadedImage(dataUrl, prefix = "plant") {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return "";
  const match = dataUrl.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return "";
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (!buffer.length || buffer.length > 8 * 1024 * 1024) return "";
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
  return `assets/uploads/${filename}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const hashBuf = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (hashBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, keyBuf);
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webp": "image/webp"
};

function createInitialState() {
  const now = Date.now();
  const history = [];
  for (let i = 23; i >= 0; i--) {
    const t = new Date(now - i * 3600 * 1000);
    const hour = t.getHours();
    const sunCurve = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
    history.push({
      timestamp: t.toISOString(),
      label: t.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      moisture: Math.round(58 - (i % 6) * 2.2 + Math.sin(i * 0.7) * 5),
      temperature: Number((22.5 + sunCurve * 5.8 + Math.sin(i * 0.5) * 0.9).toFixed(1)),
      humidity: Math.round(64 - sunCurve * 12 + Math.cos(i * 0.6) * 4),
      light: Math.round(120 + sunCurve * 1450)
    });
  }

  return {
    sensors: {
      moisture: 54,
      temperature: 24.8,
      humidity: 58,
      light: 860,
      ph: 6.4,
      battery: 92,
      signal: -56,
      rawAdc: 2228,
      source: "simulation",
      updatedAt: new Date().toISOString()
    },
    sensorConfig: {
      mode: "auto",
      dryAdc: 3200,
      wetAdc: 1400,
      lastHardwareAt: null,
      lastSource: "simulation",
      lastRawAdc: null,
      targetPlantId: ""
    },
    pump: {
      active: false,
      mode: "auto",
      threshold: 35,
      targetMoisture: 65,
      durationSec: 12,
      totalWaterLiters: 14.8,
      lastWatered: new Date(now - 6 * 3600 * 1000).toISOString()
    },
    plants: [
      {
        id: "monstera-1",
        name: "Monstera Deliciosa",
        species: "Swiss Cheese Plant",
        scientificName: "Monstera deliciosa",
        origin: "Southern Mexico & Panama",
        location: "Living Room · Window",
        zone: "Zone A",
        moisture: 62,
        temperature: 24.5,
        humidity: 60,
        light: 820,
        minMoisture: 40,
        maxMoisture: 75,
        idealTemp: "20–28°C",
        idealPh: "5.5–7.0",
        wateringDays: 4,
        lastWatered: "2 days ago",
        health: 94,
        icon: "monstera",
        photo: "assets/plants/monstera.jpg",
        lightNeed: "Bright indirect light",
        soilType: "Well-draining peat, perlite & orchid bark",
        humidityNeed: "50–70% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Easy",
        fertilizer: "Balanced liquid feed every 4 weeks (spring–summer)",
        height: "1.2–2.4 m indoors",
        benefits: "Statement tropical foliage that adds indoor humidity and softens bright living spaces.",
        careTip: "Wipe leaves monthly with a damp cloth so sunlight absorbs evenly and fenestrations stay vibrant.",
        status: "Optimal"
      },
      {
        id: "snake-1",
        name: "Snake Plant",
        species: "Dracaena trifasciata",
        scientificName: "Dracaena trifasciata",
        origin: "West Africa (Nigeria–Congo)",
        location: "Study Desk · Corner",
        zone: "Zone B",
        moisture: 31,
        temperature: 25.1,
        humidity: 48,
        light: 440,
        minMoisture: 20,
        maxMoisture: 55,
        idealTemp: "18–30°C",
        idealPh: "6.0–7.5",
        wateringDays: 10,
        lastWatered: "6 days ago",
        health: 89,
        icon: "snake",
        photo: "assets/plants/snake.jpg",
        lightNeed: "Low to bright indirect light",
        soilType: "Fast-draining cactus / succulent mix",
        humidityNeed: "30–50% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Very Easy",
        fertilizer: "Diluted succulent feed once a season",
        height: "0.6–1.2 m indoors",
        benefits: "CAM plant that releases oxygen at night and tolerates missed waterings effortlessly.",
        careTip: "Let soil dry completely between waterings—overwatering is the #1 cause of root rot.",
        status: "Optimal"
      },
      {
        id: "basil-1",
        name: "Sweet Basil",
        species: "Ocimum basilicum",
        scientificName: "Ocimum basilicum",
        origin: "Tropical Asia & India",
        location: "Kitchen · Balcony",
        zone: "Zone C",
        moisture: 32,
        temperature: 26.8,
        humidity: 54,
        light: 1280,
        minMoisture: 45,
        maxMoisture: 80,
        idealTemp: "18–29°C",
        idealPh: "6.0–7.0",
        wateringDays: 2,
        lastWatered: "1 day ago",
        health: 68,
        icon: "basil",
        photo: "assets/plants/basil.jpg",
        lightNeed: "Full sun (6–8 hrs daily)",
        soilType: "Nutrient-rich loamy potting mix",
        humidityNeed: "45–65% RH",
        toxicity: "Non-toxic & edible",
        difficulty: "Easy",
        fertilizer: "Organic herb compost or fish emulsion every 3 weeks",
        height: "0.3–0.6 m indoors",
        benefits: "Aromatic culinary herb rich in antioxidants and essential oils (linalool & eugenol).",
        careTip: "Pinch off flower buds and top leaf pairs regularly to keep the plant bushy and sweet-tasting.",
        status: "Needs Water"
      },
      {
        id: "fiddle-1",
        name: "Fiddle Leaf Fig",
        species: "Ficus lyrata",
        scientificName: "Ficus lyrata",
        origin: "Western Africa (Cameroon)",
        location: "Lounge · East Wall",
        zone: "Zone A",
        moisture: 56,
        temperature: 24.2,
        humidity: 59,
        light: 960,
        minMoisture: 38,
        maxMoisture: 70,
        idealTemp: "19–27°C",
        idealPh: "6.0–7.0",
        wateringDays: 5,
        lastWatered: "3 days ago",
        health: 91,
        icon: "fiddle",
        photo: "assets/plants/fiddle.jpg",
        lightNeed: "Bright filtered light",
        soilType: "Chunky well-aerated indoor tree mix",
        humidityNeed: "45–65% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Moderate",
        fertilizer: "High-nitrogen foliage feed monthly in spring–summer",
        height: "1.5–3.0 m indoors",
        benefits: "Iconic architectural tree with violin-shaped glossy leaves that anchor modern interiors.",
        careTip: "Rotate the pot a quarter turn every week and avoid cold drafts to prevent leaf drop.",
        status: "Optimal"
      },
      {
        id: "lily-1",
        name: "Peace Lily",
        species: "Spathiphyllum",
        scientificName: "Spathiphyllum wallisii",
        origin: "Tropical Americas",
        location: "Bedroom · Shelf",
        zone: "Zone D",
        moisture: 68,
        temperature: 22.9,
        humidity: 66,
        light: 390,
        minMoisture: 45,
        maxMoisture: 80,
        idealTemp: "18–26°C",
        idealPh: "5.8–6.5",
        wateringDays: 3,
        lastWatered: "Today",
        health: 97,
        icon: "lily",
        photo: "assets/plants/lily.jpg",
        lightNeed: "Low to medium indirect light",
        soilType: "Moist, airy peat-based potting soil",
        humidityNeed: "55–75% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Easy",
        fertilizer: "Balanced bloom feed every 6 weeks",
        height: "0.4–0.9 m indoors",
        benefits: "Produces elegant white spathes and gently signals thirst by slightly drooping its leaves.",
        careTip: "Use filtered or resting tap water to prevent brown leaf tips from chlorine or fluoride.",
        status: "Thriving"
      },
      {
        id: "aloe-1",
        name: "Aloe Vera",
        species: "Aloe barbadensis",
        scientificName: "Aloe barbadensis miller",
        origin: "Arabian Peninsula",
        location: "Terrace · Sill",
        zone: "Zone C",
        moisture: 41,
        temperature: 27.4,
        humidity: 44,
        light: 1410,
        minMoisture: 18,
        maxMoisture: 50,
        idealTemp: "18–32°C",
        idealPh: "7.0–8.5",
        wateringDays: 12,
        lastWatered: "5 days ago",
        health: 92,
        icon: "aloe",
        photo: "assets/plants/aloe.jpg",
        lightNeed: "Bright direct to indirect sun",
        soilType: "Gritty sandy succulent soil",
        humidityNeed: "25–45% RH",
        toxicity: "Mildly toxic to pets (latex)",
        difficulty: "Very Easy",
        fertilizer: "Diluted succulent fertilizer once in spring",
        height: "0.3–0.6 m indoors",
        benefits: "Clear inner leaf gel is widely used for soothing minor burns and dry skin.",
        careTip: "Wait until soil is bone-dry 5 cm deep before watering; terracotta pots prevent soggy roots.",
        status: "Optimal"
      },
      {
        id: "pothos-1",
        name: "Golden Pothos",
        species: "Epipremnum aureum",
        scientificName: "Epipremnum aureum",
        origin: "Mo'orea, French Polynesia",
        location: "Living Room · Bookshelf",
        zone: "Zone A",
        moisture: 28,
        temperature: 24.9,
        humidity: 52,
        light: 510,
        minMoisture: 40,
        maxMoisture: 72,
        idealTemp: "18–29°C",
        idealPh: "6.1–6.5",
        wateringDays: 5,
        lastWatered: "6 days ago",
        health: 64,
        icon: "pothos",
        photo: "assets/plants/pothos.jpg",
        lightNeed: "Low to bright indirect light",
        soilType: "Well-aerated peat & perlite potting mix",
        humidityNeed: "40–65% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Very Easy",
        fertilizer: "Balanced liquid feed every 4–6 weeks",
        height: "1.5–3.0 m trailing",
        benefits: "Fast-growing trailing vine that thrives on shelves and tolerates varied indoor lighting.",
        careTip: "Water thoroughly when top 3–4 cm of soil feel dry and leaves begin to curl slightly.",
        status: "Needs Water"
      },
      {
        id: "lavender-1",
        name: "English Lavender",
        species: "Lavandula angustifolia",
        scientificName: "Lavandula angustifolia",
        origin: "Mediterranean Basin",
        location: "Balcony · South Rail",
        zone: "Zone C",
        moisture: 22,
        temperature: 27.9,
        humidity: 41,
        light: 1580,
        minMoisture: 35,
        maxMoisture: 60,
        idealTemp: "16–30°C",
        idealPh: "6.5–7.5",
        wateringDays: 4,
        lastWatered: "5 days ago",
        health: 61,
        icon: "lavender",
        photo: "assets/plants/lavender.jpg",
        lightNeed: "Full sun (6+ hrs direct)",
        soilType: "Gritty alkaline potting mix with sand",
        humidityNeed: "30–50% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Moderate",
        fertilizer: "Light compost top-dress once in spring",
        height: "0.4–0.6 m indoors",
        benefits: "Fragrant purple blooms known for calming aroma and attracting pollinators outdoors.",
        careTip: "Avoid wetting the foliage; water deeply at the base and ensure strong airflow.",
        status: "Needs Water"
      },
      {
        id: "rosemary-1",
        name: "Rosemary",
        species: "Salvia rosmarinus",
        scientificName: "Salvia rosmarinus",
        origin: "Mediterranean Region",
        location: "Kitchen · Sunny Sill",
        zone: "Zone C",
        moisture: 20,
        temperature: 26.5,
        humidity: 45,
        light: 1460,
        minMoisture: 32,
        maxMoisture: 58,
        idealTemp: "15–29°C",
        idealPh: "6.0–7.0",
        wateringDays: 4,
        lastWatered: "5 days ago",
        health: 62,
        icon: "rosemary",
        photo: "assets/plants/rosemary.jpg",
        lightNeed: "Full sun (6–8 hrs daily)",
        soilType: "Sandy, fast-draining herb soil",
        humidityNeed: "35–50% RH",
        toxicity: "Non-toxic & edible",
        difficulty: "Easy",
        fertilizer: "Light organic feed every 6 weeks",
        height: "0.5–1.0 m indoors",
        benefits: "Woody culinary herb prized for roasting, infused oils, and crisp evergreen scent.",
        careTip: "Never let roots sit in standing water; prune tips lightly to encourage dense branching.",
        status: "Needs Water"
      },
      {
        id: "fern-1",
        name: "Boston Fern",
        species: "Nephrolepis exaltata",
        scientificName: "Nephrolepis exaltata",
        origin: "Tropical Americas & Africa",
        location: "Bathroom · Hanging Basket",
        zone: "Zone D",
        moisture: 36,
        temperature: 23.4,
        humidity: 68,
        light: 470,
        minMoisture: 55,
        maxMoisture: 80,
        idealTemp: "18–26°C",
        idealPh: "5.0–6.0",
        wateringDays: 2,
        lastWatered: "3 days ago",
        health: 66,
        icon: "fern",
        photo: "assets/plants/fern.jpg",
        lightNeed: "Bright filtered or partial shade",
        soilType: "Moisture-retentive peat & leaf mold mix",
        humidityNeed: "60–80% RH",
        toxicity: "Non-toxic to pets",
        difficulty: "Moderate",
        fertilizer: "Diluted liquid foliage feed every 4 weeks",
        height: "0.6–0.9 m arching",
        benefits: "Lush feathery fronds naturally boost indoor humidity and soften bright rooms.",
        careTip: "Keep soil evenly damp like a wrung-out sponge and mist fronds on dry afternoons.",
        status: "Needs Water"
      },
      {
        id: "calathea-1",
        name: "Calathea Orbifolia",
        species: "Prayer Plant",
        scientificName: "Goeppertia orbifolia",
        origin: "Bolivia & Brazil",
        location: "Bedroom · East Table",
        zone: "Zone D",
        moisture: 34,
        temperature: 23.1,
        humidity: 64,
        light: 420,
        minMoisture: 50,
        maxMoisture: 78,
        idealTemp: "18–26°C",
        idealPh: "6.0–6.5",
        wateringDays: 3,
        lastWatered: "4 days ago",
        health: 65,
        icon: "calathea",
        photo: "assets/plants/calathea.jpg",
        lightNeed: "Medium indirect light",
        soilType: "Rich, airy coco coir & perlite mix",
        humidityNeed: "60–75% RH",
        toxicity: "Non-toxic to pets",
        difficulty: "Moderate",
        fertilizer: "Weak balanced feed monthly in spring–summer",
        height: "0.6–1.0 m indoors",
        benefits: "Striking silvery-striped leaves that fold gently upward at dusk (nyctinasty).",
        careTip: "Use rainwater or filtered water to avoid crispy brown leaf margins.",
        status: "Needs Water"
      },
      {
        id: "zz-1",
        name: "ZZ Plant",
        species: "Zamioculcas zamiifolia",
        scientificName: "Zamioculcas zamiifolia",
        origin: "Eastern Africa",
        location: "Office · Hallway Console",
        zone: "Zone B",
        moisture: 38,
        temperature: 24.6,
        humidity: 49,
        light: 320,
        minMoisture: 20,
        maxMoisture: 52,
        idealTemp: "18–29°C",
        idealPh: "6.0–7.0",
        wateringDays: 14,
        lastWatered: "8 days ago",
        health: 95,
        icon: "zz",
        photo: "assets/plants/zz.jpg",
        lightNeed: "Low to bright indirect light",
        soilType: "Fast-draining cactus or perlite-heavy mix",
        humidityNeed: "30–55% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Very Easy",
        fertilizer: "Half-strength houseplant feed twice a year",
        height: "0.6–1.0 m indoors",
        benefits: "Ultra-resilient glossy foliage stores water in thick underground rhizomes.",
        careTip: "When in doubt, wait another week before watering—it thrives on light neglect.",
        status: "Thriving"
      },
      {
        id: "spider-1",
        name: "Spider Plant",
        species: "Chlorophytum comosum",
        scientificName: "Chlorophytum comosum",
        origin: "Southern Africa",
        location: "Study · Top Shelf",
        zone: "Zone B",
        moisture: 58,
        temperature: 23.8,
        humidity: 55,
        light: 740,
        minMoisture: 38,
        maxMoisture: 72,
        idealTemp: "16–27°C",
        idealPh: "6.0–6.8",
        wateringDays: 4,
        lastWatered: "1 day ago",
        health: 96,
        icon: "spider",
        photo: "assets/plants/spider.jpg",
        lightNeed: "Bright indirect light",
        soilType: "Standard well-draining potting soil",
        humidityNeed: "45–65% RH",
        toxicity: "Non-toxic to pets",
        difficulty: "Very Easy",
        fertilizer: "Balanced liquid feed every 3–4 weeks",
        height: "0.3–0.6 m arching",
        benefits: "Pet-safe cascading foliage that produces baby plantlets you can easily propagate.",
        careTip: "Keep slightly root-bound to encourage more trailing spiderettes and flowers.",
        status: "Thriving"
      },
      {
        id: "areca-1",
        name: "Areca Palm",
        species: "Butterfly Palm",
        scientificName: "Dypsis lutescens",
        origin: "Madagascar",
        location: "Living Room · Patio Door",
        zone: "Zone A",
        moisture: 64,
        temperature: 25.0,
        humidity: 61,
        light: 1020,
        minMoisture: 42,
        maxMoisture: 76,
        idealTemp: "19–28°C",
        idealPh: "6.1–6.8",
        wateringDays: 4,
        lastWatered: "1 day ago",
        health: 94,
        icon: "areca",
        photo: "assets/plants/areca.jpg",
        lightNeed: "Bright indirect sunlight",
        soilType: "Loamy, well-draining palm potting mix",
        humidityNeed: "50–70% RH",
        toxicity: "Non-toxic to pets",
        difficulty: "Easy",
        fertilizer: "Palm fertilizer with micronutrients monthly",
        height: "1.5–2.5 m indoors",
        benefits: "Airy tropical fronds bring resort-like greenery and gentle natural humidification.",
        careTip: "Allow the top 2 cm of soil to dry slightly before watering deeply.",
        status: "Thriving"
      },
      {
        id: "rubber-1",
        name: "Rubber Plant",
        species: "Ficus elastica",
        scientificName: "Ficus elastica",
        origin: "Northeast India & Southeast Asia",
        location: "Lounge · North Window",
        zone: "Zone A",
        moisture: 46,
        temperature: 24.1,
        humidity: 54,
        light: 890,
        minMoisture: 38,
        maxMoisture: 68,
        idealTemp: "18–29°C",
        idealPh: "6.0–7.0",
        wateringDays: 6,
        lastWatered: "3 days ago",
        health: 90,
        icon: "rubber",
        photo: "assets/plants/rubber.jpg",
        lightNeed: "Bright indirect light",
        soilType: "Well-draining peat, bark & perlite mix",
        humidityNeed: "40–60% RH",
        toxicity: "Mildly toxic to pets (sap)",
        difficulty: "Easy",
        fertilizer: "Balanced foliage feed every 4 weeks",
        height: "1.2–2.4 m indoors",
        benefits: "Architectural glossy burgundy-green leaves add bold contrast to bright interiors.",
        careTip: "Dust leaves regularly to keep their natural sheen and boost photosynthesis.",
        status: "Optimal"
      },
      {
        id: "jade-1",
        name: "Jade Plant",
        species: "Money Tree Succulent",
        scientificName: "Crassula ovata",
        origin: "South Africa & Mozambique",
        location: "Study · Sunny Sill",
        zone: "Zone B",
        moisture: 28,
        temperature: 25.4,
        humidity: 42,
        light: 1320,
        minMoisture: 20,
        maxMoisture: 50,
        idealTemp: "16–28°C",
        idealPh: "6.0–7.0",
        wateringDays: 10,
        lastWatered: "5 days ago",
        health: 91,
        icon: "jade",
        photo: "assets/plants/jade.jpg",
        lightNeed: "Bright sun (4+ hrs direct)",
        soilType: "Fast-draining succulent & pumice mix",
        humidityNeed: "25–45% RH",
        toxicity: "Mildly toxic to pets",
        difficulty: "Very Easy",
        fertilizer: "Succulent feed every 2 months in spring–summer",
        height: "0.4–0.9 m indoors",
        benefits: "Long-lived bonsai-like succulent with plump leaves that store moisture effortlessly.",
        careTip: "Gently squeeze a leaf: if it feels slightly soft, it is ready for a thorough soak.",
        status: "Optimal"
      },
      {
        id: "mint-1",
        name: "Garden Mint",
        species: "Mentha spicata",
        scientificName: "Mentha spicata",
        origin: "Europe & Asia",
        location: "Kitchen · Counter Pot",
        zone: "Zone C",
        moisture: 86,
        temperature: 24.4,
        humidity: 67,
        light: 1110,
        minMoisture: 50,
        maxMoisture: 80,
        idealTemp: "15–26°C",
        idealPh: "6.0–7.0",
        wateringDays: 2,
        lastWatered: "Today",
        health: 70,
        icon: "mint",
        photo: "assets/plants/mint.jpg",
        lightNeed: "Bright morning sun to partial shade",
        soilType: "Rich, moist loamy herb mix",
        humidityNeed: "50–70% RH",
        toxicity: "Non-toxic & edible",
        difficulty: "Very Easy",
        fertilizer: "Organic herb compost monthly",
        height: "0.3–0.6 m indoors",
        benefits: "Refreshing aromatic herb ideal for herbal teas, chutneys, and cooling garnishes.",
        careTip: "Soil is currently saturated—pause watering and empty the saucer to protect roots.",
        status: "Overwatered"
      },
      {
        id: "orchid-1",
        name: "Moth Orchid",
        species: "Phalaenopsis",
        scientificName: "Phalaenopsis amabilis",
        origin: "Southeast Asia & Philippines",
        location: "Bedroom · Dressing Table",
        zone: "Zone D",
        moisture: 84,
        temperature: 22.8,
        humidity: 70,
        light: 620,
        minMoisture: 40,
        maxMoisture: 70,
        idealTemp: "18–26°C",
        idealPh: "5.5–6.5",
        wateringDays: 7,
        lastWatered: "Today",
        health: 72,
        icon: "orchid",
        photo: "assets/plants/orchid.jpg",
        lightNeed: "Bright filtered indirect light",
        soilType: "Chunky fir bark & sphagnum moss",
        humidityNeed: "55–75% RH",
        toxicity: "Non-toxic to pets",
        difficulty: "Moderate",
        fertilizer: "Weak orchid feed every 2 weeks when blooming",
        height: "0.4–0.7 m indoors",
        benefits: "Long-lasting white and blush blooms add refined serenity to bright indoor spaces.",
        careTip: "Drain excess bark moisture right away so roots turn silvery-green instead of soggy.",
        status: "Overwatered"
      }
    ],
    rules: [
      {
        id: "rule-1",
        name: "Auto-Irrigate Dry Soil",
        condition: "Soil Moisture < 35%",
        action: "Activate Water Pump for 12s",
        enabled: true,
        category: "irrigation"
      },
      {
        id: "rule-2",
        name: "Heat Wave Alert",
        condition: "Temperature > 32°C",
        action: "Send Push & Dashboard Warning",
        enabled: true,
        category: "climate"
      },
      {
        id: "rule-3",
        name: "Low Sunlight Reminder",
        condition: "Light Intensity < 250 lux (day)",
        action: "Suggest Moving to Sunny Spot",
        enabled: true,
        category: "light"
      },
      {
        id: "rule-4",
        name: "Humidity Misting Prompt",
        condition: "Humidity < 38%",
        action: "Notify to Mist Tropical Leaves",
        enabled: false,
        category: "climate"
      }
    ],
    logs: [
      {
        id: "log-1",
        type: "warning",
        title: "6 plants need watering",
        detail: "Sweet Basil, Golden Pothos, Lavender, Rosemary, Boston Fern & Calathea are below target moisture.",
        time: "2 min ago"
      },
      {
        id: "log-2",
        type: "warning",
        title: "Garden Mint overwatered (86%)",
        detail: "Soil exceeds 82% safe limit. Pause irrigation and check saucer drainage.",
        time: "18 min ago"
      },
      {
        id: "log-3",
        type: "water",
        title: "Peace Lily watered automatically",
        detail: "Pump ran for 10s · Moisture rose from 41% to 68%.",
        time: "1 hr ago"
      },
      {
        id: "log-4",
        type: "sensor",
        title: "Peak sunlight detected",
        detail: "Zone C balcony reached 1,580 lux ambient intensity.",
        time: "3 hr ago"
      },
      {
        id: "log-5",
        type: "system",
        title: "ESP32 telemetry synced",
        detail: "Node #01 online · Signal -56 dBm · Battery 92%.",
        time: "6 hr ago"
      }
    ],
    users: [
      {
        id: "user-admin",
        name: "Garden Admin",
        email: "admin@florapulse.io",
        passwordHash: hashPassword("plant123"),
        createdAt: new Date(now).toISOString()
      }
    ],
    sessions: {},
    notes: {
      "monstera-1": [
        { id: "note-1", text: "Wiped leaves with damp cloth for better sunlight absorption.", createdAt: new Date(now - 2 * 86400 * 1000).toISOString() }
      ],
      "basil-1": [
        { id: "note-2", text: "Pinched top flowers to encourage fuller herb growth.", createdAt: new Date(now - 86400 * 1000).toISOString() }
      ]
    },
    history
  };
}

let state = loadState();

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("Could not read data.json, using defaults:", err.message);
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(nextState) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(nextState, null, 2), "utf8");
  } catch (err) {
    console.warn("Could not persist data.json:", err.message);
  }
}

function sendJSON(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  });
  res.end(JSON.stringify(payload));
}

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) return header.slice(7).trim();
  return "";
}

function getPublicState() {
  const { users, sessions, ...publicPart } = state;
  return publicPart;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10e6) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function addLog(type, title, detail) {
  state.logs.unshift({
    id: `log-${Date.now()}`,
    type,
    title,
    detail,
    time: "Just now"
  });
  state.logs = state.logs.slice(0, 30);
}

function computeStatus(moisture, minMoisture) {
  if (moisture < minMoisture) return "Needs Water";
  if (moisture > 82) return "Overwatered";
  if (moisture >= minMoisture + 12) return "Thriving";
  return "Optimal";
}

function computeHealth(plant) {
  const idealMid = (plant.minMoisture + plant.maxMoisture) / 2;
  const dist = Math.abs(plant.moisture - idealMid);
  const moistureScore = Math.max(45, 100 - dist * 1.3);
  const tempScore = plant.temperature >= 18 && plant.temperature <= 30 ? 96 : 72;
  return Math.round(moistureScore * 0.7 + tempScore * 0.3);
}

function adcToMoisture(rawAdc, dryAdc = 3200, wetAdc = 1400) {
  const dry = Number(dryAdc);
  const wet = Number(wetAdc);
  const raw = Number(rawAdc);
  if (!Number.isFinite(raw) || !Number.isFinite(dry) || !Number.isFinite(wet) || dry === wet) {
    return null;
  }
  const pct = ((dry - raw) / (dry - wet)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function ensureSensorConfig() {
  if (!state.sensorConfig || typeof state.sensorConfig !== "object") {
    state.sensorConfig = {
      mode: "auto",
      dryAdc: 3200,
      wetAdc: 1400,
      lastHardwareAt: null,
      lastSource: "simulation",
      lastRawAdc: null,
      targetPlantId: ""
    };
  }
  return state.sensorConfig;
}

function handleApi(req, res, pathname) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    });
    return res.end();
  }

  // Ensure newer fields exist on migrated data.json
  if (!Array.isArray(state.users)) {
    state.users = [{ id: "user-admin", name: "Garden Admin", email: "admin@florapulse.io", passwordHash: hashPassword("plant123"), createdAt: new Date().toISOString() }];
  }
  if (!state.sessions || typeof state.sessions !== "object") state.sessions = {};
  if (!state.notes || typeof state.notes !== "object") state.notes = {};

  // POST /api/auth/signup
  if (req.method === "POST" && pathname === "/api/auth/signup") {
    return readBody(req)
      .then((data) => {
        const name = String(data.name || "").trim();
        const email = String(data.email || "").trim().toLowerCase();
        const password = String(data.password || "");
        if (!name || !email || password.length < 6) {
          return sendJSON(res, 400, { error: "Name, valid email, and 6+ character password are required." });
        }
        if (state.users.some((u) => u.email.toLowerCase() === email)) {
          return sendJSON(res, 409, { error: "An account with this email already exists." });
        }
        const user = {
          id: `user-${Date.now()}`,
          name,
          email,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString()
        };
        state.users.push(user);
        const token = crypto.randomBytes(24).toString("hex");
        state.sessions[token] = { userId: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() };
        addLog("system", `New user registered: ${user.name}`, `Account created for ${user.email}.`);
        saveState(state);
        sendJSON(res, 201, { ok: true, token, user: { id: user.id, name: user.name, email: user.email } });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // POST /api/auth/login
  if (req.method === "POST" && pathname === "/api/auth/login") {
    return readBody(req)
      .then((data) => {
        const email = String(data.email || "").trim().toLowerCase();
        const password = String(data.password || "");
        const user = state.users.find((u) => u.email.toLowerCase() === email);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return sendJSON(res, 401, { error: "Invalid email or password." });
        }
        const token = crypto.randomBytes(24).toString("hex");
        state.sessions[token] = { userId: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() };
        saveState(state);
        sendJSON(res, 200, { ok: true, token, user: { id: user.id, name: user.name, email: user.email } });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // POST /api/auth/logout
  if (req.method === "POST" && pathname === "/api/auth/logout") {
    const token = getBearerToken(req);
    if (token && state.sessions[token]) {
      delete state.sessions[token];
      saveState(state);
    }
    return sendJSON(res, 200, { ok: true });
  }

  // GET /api/auth/me
  if (req.method === "GET" && pathname === "/api/auth/me") {
    const token = getBearerToken(req);
    const session = token ? state.sessions[token] : null;
    if (!session) return sendJSON(res, 401, { error: "Not authenticated" });
    return sendJSON(res, 200, { ok: true, user: { id: session.userId, name: session.name, email: session.email } });
  }

  // GET /api/state - Full dashboard snapshot (without sensitive user hashes)
  if (req.method === "GET" && pathname === "/api/state") {
    return sendJSON(res, 200, getPublicState());
  }

  // POST /api/plants/:id/notes - Add care journal note
  if (req.method === "POST" && pathname.startsWith("/api/plants/") && pathname.endsWith("/notes")) {
    const id = pathname.replace("/api/plants/", "").replace("/notes", "");
    const plant = state.plants.find((p) => p.id === id);
    if (!plant) return sendJSON(res, 404, { error: "Plant not found" });
    return readBody(req)
      .then((data) => {
        const text = String(data.text || "").trim();
        if (!text) return sendJSON(res, 400, { error: "Note text is required" });
        if (!Array.isArray(state.notes[id])) state.notes[id] = [];
        const note = { id: `note-${Date.now()}`, text, createdAt: new Date().toISOString() };
        state.notes[id].unshift(note);
        addLog("system", `Care note added for ${plant.name}`, text.slice(0, 80));
        saveState(state);
        sendJSON(res, 201, { ok: true, note, notes: state.notes[id] });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // GET /api/sensor-config - Read soil moisture sensor calibration & mode
  if (req.method === "GET" && pathname === "/api/sensor-config") {
    return sendJSON(res, 200, { ok: true, sensorConfig: ensureSensorConfig() });
  }

  // POST /api/sensor-config - Update sensor calibration (dryAdc, wetAdc, mode, targetPlantId)
  if (req.method === "POST" && pathname === "/api/sensor-config") {
    return readBody(req)
      .then((data) => {
        const cfg = ensureSensorConfig();
        if (typeof data.mode === "string" && ["auto", "sensor", "simulation"].includes(data.mode)) {
          cfg.mode = data.mode;
        }
        if (typeof data.dryAdc === "number" && Number.isFinite(data.dryAdc)) {
          cfg.dryAdc = Math.max(0, Math.min(4095, Math.round(data.dryAdc)));
        }
        if (typeof data.wetAdc === "number" && Number.isFinite(data.wetAdc)) {
          cfg.wetAdc = Math.max(0, Math.min(4095, Math.round(data.wetAdc)));
        }
        if (typeof data.targetPlantId === "string") {
          cfg.targetPlantId = data.targetPlantId;
        }
        addLog("system", `Sensor config updated (${cfg.mode.toUpperCase()})`, `Calibration Dry=${cfg.dryAdc} · Wet=${cfg.wetAdc}`);
        saveState(state);
        sendJSON(res, 200, { ok: true, sensorConfig: cfg });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // GET /api/telemetry - Live sensor reading
  if (req.method === "GET" && pathname === "/api/telemetry") {
    return sendJSON(res, 200, {
      sensors: state.sensors,
      pump: state.pump,
      sensorConfig: ensureSensorConfig(),
      plants: state.plants.map((p) => ({
        id: p.id,
        name: p.name,
        moisture: p.moisture,
        rawAdc: p.rawAdc,
        status: p.status,
        health: p.health,
        lastWatered: p.lastWatered,
        lastSensorAt: p.lastSensorAt
      }))
    });
  }

  // POST /api/ingest - Endpoint for real ESP32 / Arduino / USB Serial soil moisture sensor packets
  if (req.method === "POST" && pathname === "/api/ingest") {
    return readBody(req)
      .then((data) => {
        const s = state.sensors;
        const cfg = ensureSensorConfig();
        const rawInput =
          typeof data.rawAdc === "number" ? data.rawAdc :
          typeof data.rawSoil === "number" ? data.rawSoil :
          typeof data.adc === "number" ? data.adc : null;

        const dryAdc = typeof data.dryAdc === "number" ? data.dryAdc : cfg.dryAdc;
        const wetAdc = typeof data.wetAdc === "number" ? data.wetAdc : cfg.wetAdc;

        let computedMoisture = null;
        if (typeof data.moisture === "number" && Number.isFinite(data.moisture)) {
          computedMoisture = Math.max(0, Math.min(100, Math.round(data.moisture)));
        } else if (rawInput !== null) {
          computedMoisture = adcToMoisture(rawInput, dryAdc, wetAdc);
        }

        const source = String(data.source || (data.deviceId ? "esp32-wifi" : "sensor")).trim();
        const targetPlantId = String(data.plantId || "").trim();
        const nowIso = new Date().toISOString();

        if (computedMoisture !== null) s.moisture = computedMoisture;
        if (rawInput !== null) {
          s.rawAdc = Math.round(rawInput);
          cfg.lastRawAdc = s.rawAdc;
        } else if (computedMoisture !== null) {
          s.rawAdc = Math.round(dryAdc - (computedMoisture / 100) * (dryAdc - wetAdc));
        }
        if (typeof data.temperature === "number") s.temperature = Number(data.temperature.toFixed(1));
        if (typeof data.humidity === "number") s.humidity = Math.max(0, Math.min(100, Math.round(data.humidity)));
        if (typeof data.light === "number") s.light = Math.max(0, Math.round(data.light));
        if (typeof data.ph === "number") s.ph = Number(data.ph.toFixed(1));
        if (typeof data.battery === "number") s.battery = Math.max(0, Math.min(100, Math.round(data.battery)));
        if (typeof data.signal === "number") s.signal = Math.round(data.signal);

        s.source = source;
        s.updatedAt = nowIso;
        cfg.lastHardwareAt = nowIso;
        cfg.lastSource = source;

        let updatedPlant = null;
        if (computedMoisture !== null && targetPlantId) {
          const plant = state.plants.find((p) => p.id === targetPlantId);
          if (plant) {
            plant.moisture = computedMoisture;
            plant.rawAdc = s.rawAdc;
            plant.lastSensorAt = nowIso;
            plant.status = computeStatus(plant.moisture, plant.minMoisture);
            plant.health = computeHealth(plant);
            updatedPlant = plant;
          }
        }

        // Auto-irrigation trigger when sensor detects soil below pump threshold
        let autoWatered = false;
        if (
          state.pump.mode === "auto" &&
          computedMoisture !== null &&
          computedMoisture < state.pump.threshold
        ) {
          state.pump.active = true;
          state.pump.lastWatered = nowIso;
          autoWatered = true;
          addLog("water", "Auto-irrigation triggered by sensor", `Soil moisture ${computedMoisture}% is below ${state.pump.threshold}% threshold.`);
        } else if (computedMoisture !== null && computedMoisture >= state.pump.threshold) {
          state.pump.active = false;
        }

        state.history.push({
          timestamp: nowIso,
          label: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
          moisture: s.moisture,
          temperature: s.temperature,
          humidity: s.humidity,
          light: s.light
        });
        if (state.history.length > 36) state.history.shift();

        const adcNote = rawInput !== null ? ` · ADC ${s.rawAdc}` : "";
        const plantNote = updatedPlant ? ` (${updatedPlant.name})` : "";
        addLog("sensor", `Sensor reading received${plantNote}`, `Moisture ${s.moisture}%${adcNote} · Source: ${source}`);
        saveState(state);
        sendJSON(res, 200, {
          ok: true,
          sensors: s,
          pump: state.pump,
          sensorConfig: cfg,
          plant: updatedPlant,
          autoWatered
        });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // POST /api/pump - Trigger or configure water pump
  if (req.method === "POST" && pathname === "/api/pump") {
    return readBody(req)
      .then((data) => {
        if (typeof data.mode === "string") state.pump.mode = data.mode;
        if (typeof data.threshold === "number") state.pump.threshold = Math.max(10, Math.min(80, Math.round(data.threshold)));
        if (typeof data.active === "boolean") {
          state.pump.active = data.active;
          if (data.active) {
            state.pump.lastWatered = new Date().toISOString();
            state.pump.totalWaterLiters = Number((state.pump.totalWaterLiters + 0.35).toFixed(2));
            state.sensors.moisture = Math.min(92, state.sensors.moisture + 16);
            state.plants.forEach((p) => {
              if (!data.plantId || p.id === data.plantId) {
                p.moisture = Math.min(90, p.moisture + 18);
                p.lastWatered = "Just now";
                p.status = computeStatus(p.moisture, p.minMoisture);
                p.health = computeHealth(p);
              }
            });
            addLog("water", data.plantId ? "Targeted irrigation started" : "Irrigation cycle activated", `Soil moisture boosted to ${state.sensors.moisture}%.`);
          }
        }
        saveState(state);
        sendJSON(res, 200, { ok: true, pump: state.pump, sensors: state.sensors, plants: state.plants });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // POST /api/plants - Add a new plant
  if (req.method === "POST" && pathname === "/api/plants") {
    return readBody(req)
      .then((data) => {
        if (!data.name) return sendJSON(res, 400, { error: "Plant name is required" });
        const moisture = typeof data.moisture === "number" ? data.moisture : 55;
        const minMoisture = typeof data.minMoisture === "number" ? data.minMoisture : 35;
        const rawPhoto = String(data.photo || "").trim();
        const savedUpload = rawPhoto.startsWith("data:image/") ? saveUploadedImage(rawPhoto, "plant") : "";
        const finalPhoto = savedUpload || (!rawPhoto.startsWith("data:image/") && rawPhoto ? rawPhoto : `assets/plants/${data.icon || "monstera"}.jpg`);
        const newPlant = {
          id: `plant-${Date.now()}`,
          name: String(data.name).trim(),
          species: String(data.species || "Indoor Plant").trim(),
          scientificName: String(data.scientificName || data.species || "Indoor Plant").trim(),
          origin: String(data.origin || "Home Collection").trim(),
          location: String(data.location || "Home Garden").trim(),
          zone: String(data.zone || "Zone A").trim(),
          moisture,
          temperature: state.sensors.temperature,
          humidity: state.sensors.humidity,
          light: state.sensors.light,
          minMoisture,
          maxMoisture: Math.min(95, minMoisture + 35),
          idealTemp: String(data.idealTemp || "18–28°C"),
          idealPh: String(data.idealPh || "6.0–7.0"),
          wateringDays: Number(data.wateringDays) || 4,
          lastWatered: "Just added",
          icon: String(data.icon || "monstera"),
          photo: finalPhoto,
          lightNeed: String(data.lightNeed || "Bright indirect light").trim(),
          soilType: String(data.soilType || "Well-draining indoor potting mix").trim(),
          humidityNeed: String(data.humidityNeed || "45–65% RH").trim(),
          toxicity: String(data.toxicity || "Check species toxicity").trim(),
          difficulty: String(data.difficulty || "Easy").trim(),
          fertilizer: String(data.fertilizer || "Balanced liquid feed monthly in growing season").trim(),
          height: String(data.height || "0.4–1.0 m indoors").trim(),
          benefits: String(data.benefits || "Adds fresh greenery and supports a calming indoor space.").trim(),
          careTip: String(data.careTip || "Check top 2–3 cm of soil before watering to avoid overwatering.").trim(),
          status: computeStatus(moisture, minMoisture)
        };
        newPlant.health = computeHealth(newPlant);
        state.plants.unshift(newPlant);
        addLog("system", `Added ${newPlant.name}`, `${newPlant.location} · Min moisture ${newPlant.minMoisture}%.`);
        saveState(state);
        sendJSON(res, 201, { ok: true, plant: newPlant });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // DELETE /api/plants/:id
  if (req.method === "DELETE" && pathname.startsWith("/api/plants/")) {
    const id = pathname.replace("/api/plants/", "");
    const idx = state.plants.findIndex((p) => p.id === id);
    if (idx === -1) return sendJSON(res, 404, { error: "Plant not found" });
    const [removed] = state.plants.splice(idx, 1);
    addLog("system", `Removed ${removed.name}`, `Removed from ${removed.location}.`);
    saveState(state);
    return sendJSON(res, 200, { ok: true });
  }

  // POST /api/rules - Add rule
  if (req.method === "POST" && pathname === "/api/rules") {
    return readBody(req)
      .then((data) => {
        if (!data.name || !data.condition || !data.action) {
          return sendJSON(res, 400, { error: "name, condition, and action are required" });
        }
        const rule = {
          id: `rule-${Date.now()}`,
          name: String(data.name).trim(),
          condition: String(data.condition).trim(),
          action: String(data.action).trim(),
          enabled: true,
          category: String(data.category || "irrigation")
        };
        state.rules.unshift(rule);
        addLog("system", `Rule created: ${rule.name}`, `${rule.condition} → ${rule.action}`);
        saveState(state);
        sendJSON(res, 201, { ok: true, rule });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // PATCH /api/rules/:id - Toggle rule
  if (req.method === "PATCH" && pathname.startsWith("/api/rules/")) {
    const id = pathname.replace("/api/rules/", "");
    const rule = state.rules.find((r) => r.id === id);
    if (!rule) return sendJSON(res, 404, { error: "Rule not found" });
    return readBody(req)
      .then((data) => {
        if (typeof data.enabled === "boolean") rule.enabled = data.enabled;
        saveState(state);
        sendJSON(res, 200, { ok: true, rule });
      })
      .catch((err) => sendJSON(res, 400, { error: err.message }));
  }

  // POST /api/reset - Reset demo data (preserve registered users)
  if (req.method === "POST" && pathname === "/api/reset") {
    const keptUsers = state.users;
    const keptSessions = state.sessions;
    state = createInitialState();
    state.users = keptUsers;
    state.sessions = keptSessions;
    saveState(state);
    return sendJSON(res, 200, { ok: true, state: getPublicState() });
  }

  return sendJSON(res, 404, { error: "API route not found" });
}

function serveStatic(res, pathname) {
  let filePath = path.join(FRONTEND_DIR, pathname === "/" ? "index.html" : pathname);
  const normalized = path.normalize(filePath);

  if (!normalized.startsWith(FRONTEND_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  if (!fs.existsSync(normalized) || fs.statSync(normalized).isDirectory()) {
    filePath = path.join(FRONTEND_DIR, "index.html");
  } else {
    filePath = normalized;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/")) {
    return handleApi(req, res, url.pathname);
  }
  return serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`\n  🌿 FloraPulse Smart Plant Monitoring System`);
  console.log(`  ➜ Local Server: http://localhost:${PORT}`);
  console.log(`  ➜ API Health:   http://localhost:${PORT}/api/state\n`);
});
