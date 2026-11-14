import type { ItemValues } from "./validation";

/** Restore independent edits to an add-on before editing its parent service. */
export function restoreAddonSelections(
  item: ItemValues,
  related: ItemValues[],
): ItemValues {
  if (!item.lineId) return item;
  return {
    ...item,
    optionSelections: item.optionSelections?.flatMap((option) => {
      if (option.pricing !== "separate") return [option];
      const line = related.find(
        (line) =>
          line.parentLineId === item.lineId &&
          line.addonGroupId === option.groupId,
      );
      return line
        ? [
            {
              ...option,
              quantity: line.quantity,
              unit: line.unit,
              unitPrice: line.unitPrice,
            },
          ]
        : [];
    }),
  };
}

/** Additional items become ordinary financial lines with independent quantities. */
export function expandAdditionalItems(
  item: ItemValues,
  lineId: string,
  related: ItemValues[] = [],
): ItemValues[] {
  if (item.parentLineId) return [item];
  const parent = { ...item, lineId };
  return [
    parent,
    ...(item.optionSelections || [])
      .filter((option) => option.pricing === "separate")
      .map((option) => {
        const existing = related.find(
          (line) =>
            line.parentLineId === lineId &&
            line.addonGroupId === option.groupId,
        );
        return {
          ...existing,
          lineId: existing?.lineId || `${lineId}:${option.groupId}`,
          parentLineId: lineId,
          addonGroupId: option.groupId,
          addonChoiceId: option.choiceId,
          description:
            existing?.addonChoiceId === option.choiceId
              ? existing.description
              : `${option.name}: ${option.value} - ${item.description}`.slice(
                  0,
                  1200,
                ),
          colour: "",
          optionSelections: [],
          quantity: option.quantity || "1",
          unit: option.unit || "each",
          unitPrice: option.unitPrice || "",
          discountType: existing?.discountType || ("none" as const),
          discountValue: existing?.discountValue || "0",
        };
      }),
  ];
}

export function replaceItemGroup(
  items: ItemValues[],
  index: number,
  item: ItemValues,
  lineId: string,
): ItemValues[] {
  const group = expandAdditionalItems(item, lineId, items);
  if (index < 0) return [...items, ...group];
  if (item.parentLineId)
    return items.map((line, i) => (i === index ? item : line));
  return items.flatMap((line, i) =>
    i === index ? group : line.parentLineId === lineId ? [] : [line],
  );
}
export function removeItemGroup(
  items: ItemValues[],
  index: number,
): ItemValues[] {
  const target = items[index];
  return items.filter(
    (line, i) =>
      i !== index && !(target?.lineId && line.parentLineId === target.lineId),
  );
}
