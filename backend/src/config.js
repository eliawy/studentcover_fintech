// All settings come from environment variables (see ../../.env.example). Nothing here needs a third-party package.
const env = process.env;
module.exports = {
  port: Number(env.PORT || 3000),
  issuerName: env.ISSUER_NAME || "Fictional demo university (not a real issuer)",
  keyFile: env.ISSUER_KEY_FILE || "./data/issuer-key.json", // created on first start if it does not exist
  validDays: Number(env.CREDENTIAL_VALID_DAYS || 30),
  staticDir: env.STATIC_DIR || ""                            // set to serve the frontend without Docker/nginx
};
