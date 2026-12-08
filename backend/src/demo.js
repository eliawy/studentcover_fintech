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
    console.log("StudentCover is running.");
    console.log("  Start page:                            http://127.0.0.1:" + config.port + "/");
    console.log("  Your own case (key in the app):        http://127.0.0.1:" + config.port + "/app/open.html");
    console.log("  Presentation flow (no API key needed): http://127.0.0.1:" + config.port + "/app/case.html");
    console.log("  Planner and AI adviser:                http://127.0.0.1:" + config.port + "/app/adviser.html");
    if (!process.env.OPENAI_API_KEY) console.log("  Optional: set OPENAI_API_KEY in .env for live OpenAI voice in the adviser room. case.html does not use it.");
  });
}).catch(error => { console.error(error.message); process.exitCode = 1; });
