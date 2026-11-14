export function itemDescription(item: {
  description: string;
  colour?: string;
  optionSelections?: { name: string; value: string; pricing?: "separate" }[];
}) {
  const inlineOptions =
    item.optionSelections?.filter((option) => option.pricing !== "separate") ||
    [];
  if (inlineOptions.length) {
    const options = inlineOptions.map((option) =>
      inlineOptions.length === 1 && option.name.toLowerCase() === "colour"
        ? option.value
        : `${option.name}: ${option.value}`,
    );
    return `${item.description} - ${options.join(", ")}`;
  }
  const colour = item.colour?.trim();
  return colour ? `${item.description} - ${colour}` : item.description;
}
