export type GenderChoice = "male" | "female" | "neutral";

export interface PeerageTier {
  id: string;
  level: number;
  maleTitle: string;
  femaleTitle: string;
  neutralTitle: string;
  maleAddress: string;
  femaleAddress: string;
  neutralAddress: string;
  careerPointsRequired: number;
  gameScoreRequired: number;
  motto: string;
  crestColor: string;
  crestSymbol: string;
}

export const PEERAGE_TIERS: PeerageTier[] = [
  {
    id: "villein",
    level: 1,
    maleTitle: "Villein",
    femaleTitle: "Villeiness",
    neutralTitle: "Villein",
    maleAddress: "Goodman",
    femaleAddress: "Goodwife",
    neutralAddress: "Citizen",
    careerPointsRequired: 0,
    gameScoreRequired: 0,
    motto: "Bound to the manor soil, yet eyeing the abbey library.",
    crestColor: "#6B7280",
    crestSymbol: "wheat",
  },
  {
    id: "yeoman",
    level: 2,
    maleTitle: "Yeoman",
    femaleTitle: "Freewoman",
    neutralTitle: "Freeholder",
    maleAddress: "Master",
    femaleAddress: "Mistress",
    neutralAddress: "Freeholder",
    careerPointsRequired: 10,
    gameScoreRequired: 4,
    motto: "Sturdy steward of hearth, furrow, and yew longbow.",
    crestColor: "#78716C",
    crestSymbol: "shield",
  },
  {
    id: "esquire",
    level: 3,
    maleTitle: "Esquire",
    femaleTitle: "Gentlewoman",
    neutralTitle: "Armiger",
    maleAddress: "Esquire",
    femaleAddress: "Madam",
    neutralAddress: "Armiger",
    careerPointsRequired: 25,
    gameScoreRequired: 6,
    motto: "Of coat-armour and rising scholarly repute.",
    crestColor: "#0F766E",
    crestSymbol: "quill",
  },
  {
    id: "knight",
    level: 4,
    maleTitle: "Knight",
    femaleTitle: "Dame",
    neutralTitle: "Chevalier",
    maleAddress: "Sir",
    femaleAddress: "Dame",
    neutralAddress: "Chevalier",
    careerPointsRequired: 45,
    gameScoreRequired: 8,
    motto: "Dubbed in honour for sharp historical recall.",
    crestColor: "#1D4ED8",
    crestSymbol: "sword",
  },
  {
    id: "baronet",
    level: 5,
    maleTitle: "Baronet",
    femaleTitle: "Baronetess",
    neutralTitle: "Baronet",
    maleAddress: "Sir",
    femaleAddress: "Dame",
    neutralAddress: "Baronet",
    careerPointsRequired: 75,
    gameScoreRequired: 10,
    motto: "Hereditary keeper of the shire's chronicles.",
    crestColor: "#2563EB",
    crestSymbol: "scroll",
  },
  {
    id: "baron",
    level: 6,
    maleTitle: "Baron",
    femaleTitle: "Baroness",
    neutralTitle: "Peer of the Barony",
    maleAddress: "Lord",
    femaleAddress: "Lady",
    neutralAddress: "Lord/Lady",
    careerPointsRequired: 115,
    gameScoreRequired: 12,
    motto: "Summoned by royal writ to the Lords of Memory.",
    crestColor: "#1D6B48",
    crestSymbol: "tower",
  },
  {
    id: "viscount",
    level: 7,
    maleTitle: "Viscount",
    femaleTitle: "Viscountess",
    neutralTitle: "Viscount",
    maleAddress: "Lord",
    femaleAddress: "Lady",
    neutralAddress: "The Right Hon.",
    careerPointsRequired: 165,
    gameScoreRequired: 14,
    motto: "Vice-gerent of the realm's ancient annals.",
    crestColor: "#6D28D9",
    crestSymbol: "coronet",
  },
  {
    id: "earl",
    level: 8,
    maleTitle: "Earl",
    femaleTitle: "Countess",
    neutralTitle: "Earl of the Shire",
    maleAddress: "Lord",
    femaleAddress: "Lady",
    neutralAddress: "The Right Hon.",
    careerPointsRequired: 230,
    gameScoreRequired: 15,
    motto: "Presiding over a whole shire of classical learning.",
    crestColor: "#7E22CE",
    crestSymbol: "coronet",
  },
  {
    id: "marquess",
    level: 9,
    maleTitle: "Marquess",
    femaleTitle: "Marchioness",
    neutralTitle: "Marquisate Peer",
    maleAddress: "The Most Hon.",
    femaleAddress: "The Most Hon.",
    neutralAddress: "The Most Hon.",
    careerPointsRequired: 310,
    gameScoreRequired: 17,
    motto: "Warden of the marches from Athens to Tranquility Base.",
    crestColor: "#9D174D",
    crestSymbol: "lion",
  },
  {
    id: "duke",
    level: 10,
    maleTitle: "Duke",
    femaleTitle: "Duchess",
    neutralTitle: "Grand Peer",
    maleAddress: "His Grace",
    femaleAddress: "Her Grace",
    neutralAddress: "Your Grace",
    careerPointsRequired: 410,
    gameScoreRequired: 18,
    motto: "Highest peer of the realm beneath the throne.",
    crestColor: "#7C1D2E",
    crestSymbol: "ducal",
  },
  {
    id: "prince",
    level: 11,
    maleTitle: "Prince of the Realm",
    femaleTitle: "Princess of the Realm",
    neutralTitle: "Royal Highness",
    maleAddress: "His Royal Highness",
    femaleAddress: "Her Royal Highness",
    neutralAddress: "Your Royal Highness",
    careerPointsRequired: 540,
    gameScoreRequired: 19,
    motto: "Heir to the full inheritance of Western civilization.",
    crestColor: "#B45309",
    crestSymbol: "scepter",
  },
  {
    id: "sovereign",
    level: 12,
    maleTitle: "King",
    femaleTitle: "Queen",
    neutralTitle: "Sovereign",
    maleAddress: "His Majesty",
    femaleAddress: "Her Majesty",
    neutralAddress: "Your Majesty",
    careerPointsRequired: 700,
    gameScoreRequired: 20,
    motto: "Crowned Sovereign of Crown & Chronicle.",
    crestColor: "#C59B27",
    crestSymbol: "crown",
  },
];

export function getTitleForGender(tier: PeerageTier, gender: GenderChoice): string {
  if (gender === "male") return tier.maleTitle;
  if (gender === "female") return tier.femaleTitle;
  return tier.neutralTitle;
}

export function getAddressForGender(tier: PeerageTier, gender: GenderChoice): string {
  if (gender === "male") return tier.maleAddress;
  if (gender === "female") return tier.femaleAddress;
  return tier.neutralAddress;
}

export function getCareerTier(careerPoints: number): PeerageTier {
  let current = PEERAGE_TIERS[0];
  for (const tier of PEERAGE_TIERS) {
    if (careerPoints >= tier.careerPointsRequired) {
      current = tier;
    } else {
      break;
    }
  }
  return current;
}

export function getNextCareerTier(careerPoints: number): PeerageTier | null {
  for (const tier of PEERAGE_TIERS) {
    if (careerPoints < tier.careerPointsRequired) {
      return tier;
    }
  }
  return null;
}

export function getGameTier(score: number): PeerageTier {
  let current = PEERAGE_TIERS[0];
  for (const tier of PEERAGE_TIERS) {
    if (score >= tier.gameScoreRequired) {
      current = tier;
    } else {
      break;
    }
  }
  return current;
}

export function getPeerageById(id: string): PeerageTier {
  return PEERAGE_TIERS.find((t) => t.id === id) ?? PEERAGE_TIERS[0];
}
