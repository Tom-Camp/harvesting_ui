export default {
  extends: ["@commitlint/config-conventional"],
  // beb2acf "Dependbot" (#132) was merged before commitlint ran in CI and can't be
  // reworded on develop/main. Safe to remove after v0.3.2 is released.
  ignores: [(message) => message.trim() === "Dependbot"],
};
