// Reviewed first batch: 17 base models plus the 13 explicitly unregistrable service variants.
// The base records already carry GTABase prices and GTA Town specs; only new
// observations or disagreements belong here, not a copy of the entire snapshot.
export const reviewedBaseVehicles = new Set([
  "albany-primo", "annis-elegy-90", "benefactor-xls", "bravado-bison", "bravado-bison-1800",
  "bravado-buffalo-07", "bravado-buffalo-19", "bravado-gauntlet-custom-69", "bravado-youga-74",
  "canis-mesa", "classique-stallion-68", "declasse-granger", "grotti-cheetah-95", "karin-futo-85",
  "maibatsu-penumbra-ff-97", "maibatsu-sanchez", "pfister-comet-88",
]);

export const vehicleSpecDisputes = {
  "albany-primo": {
    drivetrain: {candidate: "FWD", url: "https://www.gtabase.com/gta-6/vehicles/primo"},
  },
  "vapid-dominator-65": {
    seats: {candidate: 4, url: "https://www.gtabase.com/vehicles/gta-6/dominator-67"},
  },
  "bravado-youga-74": {
    seats: {candidate: 2, url: "https://www.gtabase.com/gta-6/vehicles/youga-classic"},
  },
  "bravado-bison-1800": {
    seats: {candidate: 6, url: "https://www.gtabase.com/vehicles/gta-6/bison-ii"},
  },
};

export const vehicleEvidenceUpdates = {
  "bravado-bison-1800": {
    gtabase: "https://www.gtabase.com/vehicles/gta-6/bison-ii",
    registerText: "$8,250",
    saleText: "$1,050–$5,800",
    cargo: 6,
    drivetrain: "AWD",
  },
};
