/** A venue's position to about a kilometre: enough for a map of the area, without giving away the door. */
export const roughly = (lat: number, lng: number): string => `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
