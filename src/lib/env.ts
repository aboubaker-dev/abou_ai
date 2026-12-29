/** True in the single-file preview build, where the host blocks network, downloads, print and mic. */
export const SANDBOX = import.meta.env.MODE === 'preview';
