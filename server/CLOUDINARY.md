# Cloudinary Image Storage Configuration

New image uploads in Ochatlive use Cloudinary by default via the existing `cloudinary` SDK.

## Required Environment Variables (Placeholders)

Set these in the backend server environment (`ochatlive/server/.env` or your host's secret manager):

```env
# Storage provider for new images (profile photos, room images, chat images, avatars, stories, event covers, Moments images)
IMAGES_STORAGE_PROVIDER=cloudinary

# Storage provider for Moments videos (keep 'gridfs' unless video delivery is also moved to Cloudinary)
MOMENTS_STORAGE_PROVIDER=gridfs

# Cloudinary credentials from your Cloudinary Console
CLOUDINARY_CLOUD_NAME=<your_cloud_name>
CLOUDINARY_API_KEY=<your_api_key>
CLOUDINARY_API_SECRET=<your_api_secret>
```

## Behavior

- **Fail-fast enforcement**: When `IMAGES_STORAGE_PROVIDER=cloudinary` (default) and any of the three `CLOUDINARY_*` variables is missing, new image uploads fail with HTTP `503` (`CloudinaryConfigError`) instead of silently falling back to inline base64 or GridFS.
- **Optimization**: Images are processed with `sharp` before upload (EXIF stripped via `.rotate()`, resized, converted to WebP) and public Cloudinary URLs include `f_auto,q_auto`. Frontend image elements use eager loading (`loading="eager"`).
- **Access control for Moments**: Moments images stored in Cloudinary use `type: 'authenticated'` (not public `upload`). The API verifies viewer authorization (visibility, blocks, hidden state, and `?mt=` token) on every request before redirecting (`302`, `Cache-Control: private, no-store`) to a signed authenticated Cloudinary URL.
- **Legacy compatibility**: Existing GridFS references (`/api/v1/users/avatar/:fileId`, `/api/v1/chat/stories/media/:fileId`, `/api/v1/rooms/events/image/:fileId`, and `GRIDFS` `MomentMediaAsset` records), inline `data:` URLs, and `/uploads/` paths remain readable without data migration or deletion.
