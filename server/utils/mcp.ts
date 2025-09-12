export function asJsonContent(data: unknown) {
  return [{ type: 'json', data }] as const;
}

export function asTextContent(text: string) {
  return [{ type: 'text', text }] as const;
}
