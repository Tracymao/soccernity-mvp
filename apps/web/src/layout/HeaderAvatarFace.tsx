// What sits inside the signed-in header avatar circle (B-230, Decision Log
// #417 item 2 / #468; the default avatar replaced the initials in Decision Log #932).
//
//   - an APPROVED picture -> the picture;
//   - otherwise (no picture, or one still pending / rejected) -> the default avatar
//     (components/DefaultAvatar), the same silhouette the profile page and the Edit profile
//     dialog show for the same person. The pending / rejected picture is never shown here: only
//     the owner can see those, and the Create Profile / Edit Profile screens own that;
//   - the profile still loading, or its fetch failed -> nothing (the plain
//     circle, exactly as before), so the figure never flashes while the profile loads.
//
// A picture that cannot be loaded (a broken or not-yet-public object-store URL,
// B-207) falls back to the default avatar rather than leaving a broken-image icon.
import type { UserProfile } from "../api/users";
import AvatarPicture from "../components/DefaultAvatar/AvatarPicture";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";
import { approvedPictureUrl } from "../lib/ownPictureCopy";

export default function HeaderAvatarFace({ profile }: { profile: UserProfile | null }) {
  if (!profile) return null;

  // The same rule the post box uses (lib/ownPictureCopy.ts): only an approved picture is drawn.
  const pictureUrl = approvedPictureUrl(profile.avatar);
  if (pictureUrl) {
    return <AvatarPicture src={pictureUrl} className="sn-header__avatar-img" />;
  }

  return <DefaultAvatar />;
}
