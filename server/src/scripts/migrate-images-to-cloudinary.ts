import crypto from 'node:crypto'
import { GridFSBucket, MongoClient, ObjectId } from 'mongodb'
import sharp from 'sharp'

import {
  requireCloudinary,
  uploadImageBufferToCloudinary,
} from '../config/cloudinary.js'
import { env } from '../config/env.js'

const APPLY = process.argv.includes('--apply')
const OBJECT_ID_RE = /^[a-f\d]{24}$/i

function parseDataUrl(dataUrl: string): Buffer | null {
  const match = dataUrl.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/)
  if (!match) return null
  return Buffer.from(match[1], 'base64')
}

async function optimizeBuffer(buffer: Buffer, maxDim: number, quality = 82): Promise<Buffer> {
  return sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error' })
    .rotate()
    .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer()
}

async function readGridFsFile(bucket: GridFSBucket, fileId: string): Promise<Buffer | null> {
  if (!OBJECT_ID_RE.test(fileId)) return null
  const id = new ObjectId(fileId)
  const exists = await bucket.find({ _id: id }).limit(1).toArray()
  if (exists.length === 0) return null

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    const stream = bucket.openDownloadStream(id)
    stream.on('data', (chunk: Buffer) => chunks.push(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(Buffer.concat(chunks)))
  })
}

async function main() {
  requireCloudinary()
  const client = new MongoClient(env.DATABASE_URL, { maxPoolSize: 5 })
  await client.connect()
  const db = client.db()
  const bucket = new GridFSBucket(db, { bucketName: 'momentMedia' })

  const summary = {
    mode: APPLY ? 'APPLY' : 'DRY_RUN',
    roomsMigrated: 0,
    roomUploads: 0,
    userPhotosMigrated: 0,
    avatarsMigrated: 0,
    storiesMigrated: 0,
    eventsMigrated: 0,
    eventsMissingGridFs: 0,
    momentAssetsMigrated: 0,
    bytesReclaimedFromDocs: 0,
    bytesUploadedToCloudinary: 0,
  }

  try {
    // 1. Rooms (inline base64 avatarUrl / coverUrl)
    const rooms = await db
      .collection('Room')
      .find({
        $or: [
          { avatarUrl: { $regex: '^data:' } },
          { coverUrl: { $regex: '^data:' } },
        ],
      })
      .project({ _id: 1, roomCode: 1, avatarUrl: 1, coverUrl: 1 })
      .toArray()

    for (const room of rooms) {
      const hashToUrl = new Map<string, string>()
      const update: Record<string, string> = {}

      for (const field of ['avatarUrl', 'coverUrl'] as const) {
        const val = room[field]
        if (typeof val !== 'string' || !val.startsWith('data:')) continue
        const raw = parseDataUrl(val)
        if (!raw) continue
        const hash = crypto.createHash('sha256').update(raw).digest('hex')
        summary.bytesReclaimedFromDocs += val.length

        let cloudUrl = hashToUrl.get(hash)
        if (!cloudUrl) {
          if (APPLY) {
            const optimized = await optimizeBuffer(raw, 1024, 82)
            const uploaded = await uploadImageBufferToCloudinary({
              buffer: optimized,
              folder: `ochat/rooms/${room.roomCode}`,
              deliveryType: 'upload',
            })
            cloudUrl = uploaded.optimizedUrl
            summary.bytesUploadedToCloudinary += uploaded.bytes
            summary.roomUploads++
          } else {
            cloudUrl = `<dry-run:ochat/rooms/${room.roomCode}>`
            summary.roomUploads++
          }
          hashToUrl.set(hash, cloudUrl)
        }
        update[field] = cloudUrl
      }

      if (Object.keys(update).length > 0) {
        if (APPLY) {
          await db.collection('Room').updateOne({ _id: room._id }, { $set: update })
        }
        summary.roomsMigrated++
      }
    }

    // 2. UserPhoto (inline base64 url)
    const photos = await db
      .collection('UserPhoto')
      .find({ url: { $regex: '^data:' } })
      .project({ _id: 1, userId: 1, url: 1 })
      .toArray()

    for (const photo of photos) {
      const val = photo.url
      if (typeof val !== 'string') continue
      const raw = parseDataUrl(val)
      if (!raw) continue
      summary.bytesReclaimedFromDocs += val.length

      if (APPLY) {
        const optimized = await optimizeBuffer(raw, 1600, 82)
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: optimized,
          folder: `ochat/users/${String(photo.userId)}`,
          deliveryType: 'upload',
        })
        await db.collection('UserPhoto').updateOne(
          { _id: photo._id },
          { $set: { url: uploaded.optimizedUrl, publicId: uploaded.publicId } },
        )
        summary.bytesUploadedToCloudinary += uploaded.bytes
      }
      summary.userPhotosMigrated++
    }

    // 3. User.avatarUrl (GridFS)
    const avatarPrefix = '/api/v1/users/avatar/'
    const users = await db
      .collection('User')
      .find({ avatarUrl: { $regex: '^/api/v1/users/avatar/' } })
      .project({ _id: 1, avatarUrl: 1 })
      .toArray()

    for (const user of users) {
      const fileId = String(user.avatarUrl).slice(avatarPrefix.length).trim()
      const raw = await readGridFsFile(bucket, fileId)
      if (!raw) continue
      if (APPLY) {
        const optimized = await optimizeBuffer(raw, 512, 84)
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: optimized,
          folder: `ochat/avatars/${String(user._id)}`,
          deliveryType: 'upload',
        })
        await db.collection('User').updateOne(
          { _id: user._id },
          { $set: { avatarUrl: uploaded.optimizedUrl } },
        )
        summary.bytesUploadedToCloudinary += uploaded.bytes
      }
      summary.avatarsMigrated++
    }

    // 4. UserStory.mediaUrl (GridFS)
    const storyPrefix = '/api/v1/chat/stories/media/'
    const stories = await db
      .collection('UserStory')
      .find({ mediaUrl: { $regex: '^/api/v1/chat/stories/media/' } })
      .project({ _id: 1, userId: 1, mediaUrl: 1 })
      .toArray()

    for (const story of stories) {
      const fileId = String(story.mediaUrl).slice(storyPrefix.length).trim()
      const raw = await readGridFsFile(bucket, fileId)
      if (!raw) continue
      if (APPLY) {
        const optimized = await optimizeBuffer(raw, 1080, 78)
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: optimized,
          folder: `ochat/stories/${String(story.userId)}`,
          deliveryType: 'upload',
        })
        await db.collection('UserStory').updateOne(
          { _id: story._id },
          { $set: { mediaUrl: uploaded.optimizedUrl } },
        )
        summary.bytesUploadedToCloudinary += uploaded.bytes
      }
      summary.storiesMigrated++
    }

    // 5. RoomEvent.imageUrl (GridFS)
    const eventPrefix = '/api/v1/rooms/events/image/'
    const events = await db
      .collection('RoomEvent')
      .find({ imageUrl: { $regex: '^/api/v1/rooms/events/image/' } })
      .project({ _id: 1, roomId: 1, imageUrl: 1 })
      .toArray()

    for (const evt of events) {
      const fileId = String(evt.imageUrl).slice(eventPrefix.length).trim()
      const raw = await readGridFsFile(bucket, fileId)
      if (!raw) {
        summary.eventsMissingGridFs++
        continue
      }
      if (APPLY) {
        const room = await db.collection('Room').findOne({ _id: evt.roomId }, { projection: { roomCode: 1 } })
        const roomCode = typeof room?.roomCode === 'string' ? room.roomCode : String(evt.roomId)
        const optimized = await optimizeBuffer(raw, 720, 82)
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: optimized,
          folder: `ochat/events/${roomCode}`,
          deliveryType: 'upload',
        })
        await db.collection('RoomEvent').updateOne(
          { _id: evt._id },
          { $set: { imageUrl: uploaded.optimizedUrl } },
        )
        summary.bytesUploadedToCloudinary += uploaded.bytes
      }
      summary.eventsMigrated++
    }

    // 6. MomentMediaAsset (GridFS IMAGE -> Cloudinary authenticated)
    const assets = await db
      .collection('MomentMediaAsset')
      .find({ provider: 'GRIDFS', kind: 'IMAGE', status: { $ne: 'DELETED' } })
      .toArray()

    for (const asset of assets) {
      const raw = await readGridFsFile(bucket, String(asset.storageRef))
      if (!raw) continue
      const thumbRaw = asset.thumbnailRef
        ? await readGridFsFile(bucket, String(asset.thumbnailRef))
        : null

      if (APPLY) {
        const uploaderFolder = `ochat/moments/${String(asset.uploaderId)}`
        const [mainUploaded, thumbUploaded] = await Promise.all([
          uploadImageBufferToCloudinary({
            buffer: raw,
            folder: uploaderFolder,
            deliveryType: 'authenticated',
          }),
          thumbRaw
            ? uploadImageBufferToCloudinary({
                buffer: thumbRaw,
                folder: uploaderFolder,
                deliveryType: 'authenticated',
              })
            : Promise.resolve(null),
        ])

        await db.collection('MomentMediaAsset').updateOne(
          { _id: asset._id },
          {
            $set: {
              provider: 'CLOUDINARY',
              storageRef: mainUploaded.publicId,
              ...(thumbUploaded ? { thumbnailRef: thumbUploaded.publicId } : {}),
            },
          },
        )

        if (asset.momentId) {
          await db.collection('Moment').updateOne(
            { _id: asset.momentId, 'media.mediaId': asset._id },
            { $set: { 'media.$.publicId': mainUploaded.publicId } },
          )
        }
        summary.bytesUploadedToCloudinary += mainUploaded.bytes + (thumbUploaded?.bytes ?? 0)
      }
      summary.momentAssetsMigrated++
    }

    console.log(JSON.stringify(summary, null, 2))
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error('[migrate-images] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
