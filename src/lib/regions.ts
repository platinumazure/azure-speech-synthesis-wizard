export interface SpeechRegion {
  id: string;
  label: string;
}

/**
 * Curated list of regions known to support the Speech Services F0 (free)
 * SKU. Not exhaustive -- Azure's region support changes over time -- but
 * covers the common, low-latency choices for North America, Europe, and
 * Asia-Pacific streamers.
 */
export const F0_SPEECH_REGIONS: SpeechRegion[] = [
  { id: "eastus", label: "East US" },
  { id: "eastus2", label: "East US 2" },
  { id: "westus", label: "West US" },
  { id: "westus2", label: "West US 2" },
  { id: "westus3", label: "West US 3" },
  { id: "centralus", label: "Central US" },
  { id: "canadacentral", label: "Canada Central" },
  { id: "northeurope", label: "North Europe" },
  { id: "westeurope", label: "West Europe" },
  { id: "uksouth", label: "UK South" },
  { id: "francecentral", label: "France Central" },
  { id: "germanywestcentral", label: "Germany West Central" },
  { id: "swedencentral", label: "Sweden Central" },
  { id: "southeastasia", label: "Southeast Asia" },
  { id: "eastasia", label: "East Asia" },
  { id: "japaneast", label: "Japan East" },
  { id: "koreacentral", label: "Korea Central" },
  { id: "australiaeast", label: "Australia East" },
  { id: "centralindia", label: "Central India" },
  { id: "brazilsouth", label: "Brazil South" },
];

export function findRegion(id: string): SpeechRegion | undefined {
  return F0_SPEECH_REGIONS.find((r) => r.id === id);
}
