import globals from "globals";
export default [{ files: ["**/*.js", "**/*.mjs"], ignores: ["node_modules/**"], languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.browser, ...globals.node } }, rules: { "no-unused-vars": "error", "no-undef": "error" } }];
