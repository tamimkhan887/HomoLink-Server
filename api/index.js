/* global require, module, console */
/* eslint-disable @typescript-eslint/no-require-imports */
let cachedApp = null;
let loadError = null;

function getApp() {
  if (cachedApp) return cachedApp;
  try {
    const mod = require("../dist/src/app.js");
    cachedApp = mod.default || mod.app || mod;
    return cachedApp;
  } catch (err) {
    loadError = err;
    console.error("[vercel cold-start error]", err);
    return null;
  }
}

module.exports = (req, res) => {
  const app = getApp();
  if (!app) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        success: false,
        message: "Server initialization failed",
        error: loadError ? String(loadError.message || loadError) : "Unknown error",
      })
    );
    return;
  }
  return app(req, res);
};
