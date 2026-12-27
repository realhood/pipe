export const latinDigits = text => text
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660);
