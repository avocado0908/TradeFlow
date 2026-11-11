export function itemDescription(item: {
  description: string;
  colour?: string;
}) {
  const colour = item.colour?.trim();
  return colour ? `${item.description} - ${colour}` : item.description;
}
