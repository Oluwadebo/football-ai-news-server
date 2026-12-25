// server.js
require("dotenv").config();
const path = require("path");

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const cron = require("node-cron");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");

const articleRoutes = require("./src/routes/articles");
const adminRoutes = require("./src/routes/admin");
const discoverRoutes = require("./src/routes/discover");
const { runAutomationCycle } = require("./src/jobs/automationJob");
const { getAutomation } = require("./src/config/automationState");
const standingsRoutes = require("./src/routes/standings");
const {
  syncFootballTargets,
  getLiveTargets,
} = require("./src/services/dynamicConfig");

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Added images.unsplash.com and general http: for flexibility
        imgSrc: [
          "'self'",
          "data:",
          "https:",
          "http:",
          "res.cloudinary.com",
          "images.unsplash.com",
        ],
      },
    },
    // Add this to prevent cross-origin loading issues
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use(
  cors({
    origin: [
      "http://localhost:5173", // Local dev
      process.env.FRONTEND_URL, // Vercel URL from env
    ].filter(Boolean),
    methods: ["GET", "POST", "DELETE", "PATCH"],
    credentials: true,
  }),
);
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: "Too many requests from this IP",
});
app.use("/api/", limiter);

app.use("/api/articles", articleRoutes);
app.use("/api/standings", standingsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", discoverRoutes);

// CORS
app.get("/", async (req, res) => {
  try {
    res.json({
      message: "Football AI News API Server",
      status: "running",
      automation: (await getAutomation()) ? "ENABLED" : "DISABLED",
      endpoints: [
        "/api/articles",
        "/api/admin",
        "/api/standings",
        "/api/discover-news",
      ],
    });
  } catch (err) {
    console.error("Server status route error:", err);
    res.status(500).json({ error: "Failed to fetch server status" });
  }
});
// if (process.env.NODE_ENV === "production") {
//   const distPath = path.join(__dirname, "../frontend/dist");
//   app.use(express.static(distPath));

//   // FIXED: Express 5.x compatible catch-all route
//   // Must come AFTER API routes and AFTER static files
//   app.get(/.*/, (req, res, next) => {
//     // Skip API routes
//     if (req.path.startsWith("/api")) {
//       return next();
//     }
//     res.sendFile(path.join(distPath, "index.html"));
//   });
// }
// app.use(
//   cors({
//     origin: process.env.FRONTEND_URL || "http://localhost:5173",
//     methods: ["GET", "POST", "DELETE", "PATCH"],
//     credentials: true,
//   }),
// );

// app.use(
//   cors({
//     origin: process.env.FRONTEND_URL,
//        methods: ["GET", "POST", "DELETE", "PATCH"],
//     credentials: true,
//   }),
// );

// app.use(express.json());

// Routes - Clean & Clear
// app.use("/api/articles", articleRoutes);
// app.use("/api/standings", standingsRoutes);
// app.use("/api/admin", adminRoutes);
// app.use("/api", discoverRoutes); // discover-news etc.

// MongoDB Connection with better options
const connectDB = async (retries = 3) => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  while (retries) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 30000,
        socketTimeoutMS: 60000,
        connectTimeoutMS: 30000,
        family: 4,
      });
      console.log("✅ MongoDB connected successfully");
      return;
    } catch (err) {
      console.error(
        `❌ MongoDB connection failed (${retries} retries left):`,
        err.message,
      );
      retries -= 1;
      if (retries === 0) {
        throw err;
      }
      await new Promise((res) => setTimeout(res, 5000));
    }
  }
};

const PORT = process.env.PORT || 5000;
let server;

async function startServer() {
  await connectDB();
  const automationEnabled = await getAutomation();

  server = app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`Automation: ${automationEnabled ? "ENABLED" : "DISABLED"}`);
  });

  cron.schedule("0 * * * *", async () => {
    try {
      if (!(await getAutomation())) {
        console.log("⏸️ Automation disabled → skipping cycle");
        return;
      }

      console.log(`[${new Date().toISOString()}] Starting automated news cycle...`);
      await runAutomationCycle();
      console.log("✅ News cycle completed successfully");
    } catch (err) {
      console.error("❌ News cycle failed:", err.message);
    }
  });

  setTimeout(async () => {
    try {
      if (!(await getAutomation())) return;

      console.log("🔄 Syncing football targets...");
      await syncFootballTargets();

      console.log("🚀 Running initial news cycle...");
      await runAutomationCycle();
    } catch (err) {
      console.error("❌ Initial automation failed:", err.message);
    }
  }, 8000);
}

startServer().catch((err) => {
  console.error("❌ Server startup failed:", err.message);
  process.exitCode = 1;
});

process.on("SIGTERM", async () => {
  console.log("SIGTERM received, shutting down gracefully");
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
  await mongoose.connection.close();
  process.exit(0);
});
