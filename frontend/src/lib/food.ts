export const CATEGORIES = [
  { id: "cooked_meals", label: "Cooked meals" },
  { id: "bakery", label: "Bakery" },
  { id: "produce", label: "Fruit & vegetables" },
  { id: "dairy", label: "Dairy" },
  { id: "packaged", label: "Packaged food" },
  { id: "beverages", label: "Beverages" },
  { id: "other", label: "Other" },
] as const;

export const STORAGE = [
  { id: "room_temperature", label: "Room temperature" },
  { id: "refrigerated", label: "Keep refrigerated" },
  { id: "frozen", label: "Keep frozen" },
  { id: "keep_hot", label: "Keep hot (above 60°C)" },
] as const;

export const ALLERGENS = [
  { id: "gluten", label: "Gluten" }, { id: "dairy", label: "Milk" }, { id: "eggs", label: "Eggs" },
  { id: "nuts", label: "Nuts" }, { id: "soy", label: "Soy" }, { id: "fish", label: "Fish" },
  { id: "shellfish", label: "Shellfish" }, { id: "sesame", label: "Sesame" },
] as const;

type Item = { readonly id: string; readonly label: string };
export const labelOf = (list: readonly Item[], id?: string | null) => list.find((i) => i.id === id)?.label ?? id ?? "";

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
