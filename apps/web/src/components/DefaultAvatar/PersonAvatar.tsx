// What fills an avatar circle for a person on a list: their approved picture when the server sent one for this
// viewer (Decision Log #934), else the default avatar. The picture goes through AvatarPicture, so a picture that
// fails to load falls back to the default avatar too. The image is decorative (alt text empty): every place
// already shows the person's name, and the circle around it keeps its own size, shape and accessible name.
import AvatarPicture from "./AvatarPicture";
import DefaultAvatar from "./DefaultAvatar";

export default function PersonAvatar({ url }: { url?: string | null }) {
  return url ? <AvatarPicture src={url} className="sn-avatar-picture" /> : <DefaultAvatar />;
}
