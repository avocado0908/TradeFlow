export function itemDescription(item: {
  description: string;
  colour?: string;
  optionSelections?: { name: string; value: string }[];
}) {
  if (item.optionSelections?.length) {
    const options = item.optionSelections.map((option) =>
      item.optionSelections?.length === 1 &&
      option.name.toLowerCase() === "colour"
        ? option.value
        : `${option.name}: ${option.value}`,
    );
    return `${item.description} - ${options.join(", ")}`;
  }
  const colour = item.colour?.trim();
  return colour ? `${item.description} - ${colour}` : item.description;
}
