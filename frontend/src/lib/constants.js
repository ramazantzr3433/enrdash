export const TEMPERATURES = [
  {
    value: "sıcak",
    label: "Sıcak",
    badge: "bg-[#E53935]/10 text-[#E53935] border border-[#E53935]/30",
    dot: "bg-[#E53935]",
  },
  {
    value: "ılık",
    label: "Ilık",
    badge: "bg-amber-100 text-amber-800 border border-amber-300",
    dot: "bg-amber-500",
  },
  {
    value: "soğuk",
    label: "Soğuk",
    badge: "bg-sky-100 text-sky-800 border border-sky-300",
    dot: "bg-sky-500",
  },
  {
    value: "pasif",
    label: "Pasif",
    badge: "bg-gray-100 text-gray-600 border border-gray-300",
    dot: "bg-gray-400",
  },
];

export const temperatureMeta = (value) =>
  TEMPERATURES.find((t) => t.value === value) || null;
