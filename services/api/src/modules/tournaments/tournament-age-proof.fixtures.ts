// TRN-4N. Real 2 by 2 images (made with sharp) for specs: the upload now refuses a file that cannot be decoded.
// Specs only; nothing imports this in the app.
export const GOOD_JPEG = Buffer.from(
  '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwC6AnAl/9k=',
  'base64',
);
export const GOOD_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWOo3qlZvVOTAUIBACeCBXU2awAGAAAAAElFTkSuQmCC',
  'base64',
);
export const GOOD_WEBP = Buffer.from('UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoCAAIAAUAmJaACdLoAA5gA/ukiH/r0f/no//PR/ko/Qo2US+YAAA==', 'base64');
/** A good signature and a damaged body. */
export const DAMAGED_PNG = Buffer.concat([GOOD_PNG.subarray(0, 40), Buffer.from('this is not image data')]);
export const DAMAGED_JPEG = Buffer.concat([GOOD_JPEG.subarray(0, 30), Buffer.from('this is not image data')]);
export const A_PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
