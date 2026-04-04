declare module '*.svg';
declare module '*.svg?url';
declare module '*.md?raw' {
  const content: string;
  export default content;
}
