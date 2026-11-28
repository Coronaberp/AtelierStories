import { register } from "node:module";

// The Node component tests import the same styles and images as the Vite app.
register("./test-asset-loader.mjs", import.meta.url);
