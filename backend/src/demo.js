const path = require("node:path");
process.env.STATIC_DIR = path.resolve(__dirname, "../../frontend/public");
const config = require("./config");
const { createServer } = require("./server");

createServer().then(server => {
  server.on("error", error => {
    console.error("Could not start StudentCover:", error.message);
    process.exitCode = 1;
  });
  server.listen(config.port, "127.0.0.1", () => {
    console.log("Open the AI adviser at http://127.0.0.1:" + config.port + "/app/adviser.html");
    if (!process.env.OPENAI_API_KEY) console.log("Set OPENAI_API_KEY in .env and restart to enable live voice and AI chat.");
  });
}).catch(error => { console.error(error.message); process.exitCode = 1; });
