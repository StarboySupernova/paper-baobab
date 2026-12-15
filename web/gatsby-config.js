require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});
module.exports = {
  siteMetadata: {
    title: "Paper Baobab",
    description: "A little practice. A world of possibility.",
    siteUrl:
      process.env.SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
        : "http://localhost:3000"),
  },
  plugins: [],
};
