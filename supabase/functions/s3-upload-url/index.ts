// Supabase Edge Function: returns a short-lived presigned upload URL for the S3 (Garage) bucket.
// The S3 keys live ONLY here, as Supabase secrets. Never put them in the website code.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { S3Client, PutObjectCommand } from 'npm:@aws-sdk/client-s3@3'
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@3'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

const endpoint = Deno.env.get('S3_ENDPOINT')!.replace(/\/$/, '')
const bucket = Deno.env.get('S3_BUCKET')!
// Where files are publicly readable. Set S3_PUBLIC_BASE if the host gives you a separate web URL.
const publicBase = (Deno.env.get('S3_PUBLIC_BASE') ?? `${endpoint}/${bucket}`).replace(/\/$/, '')

const s3 = new S3Client({
  region: Deno.env.get('S3_REGION') ?? 'garage',
  endpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: Deno.env.get('S3_ACCESS_KEY_ID')!,
    secretAccessKey: Deno.env.get('S3_SECRET_ACCESS_KEY')!,
  },
})

const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const KINDS = ['thumbnails', 'avatars']
const MAX_BYTES = 500_000

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  )
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  // Log why the check failed; never log the token itself.
  if (authError) console.warn('Auth check failed:', authError.status, authError.code, authError.message)
  if (!user) return json({ error: 'Not signed in' }, 401)

  let body
  try { body = await req.json() } catch { return json({ error: 'Bad request' }, 400) }
  const { kind, contentType, size } = body ?? {}
  if (!KINDS.includes(kind) || !TYPES[contentType]) return json({ error: 'Bad request' }, 400)
  if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) return json({ error: 'File too large' }, 400)
  const key = `${kind}/${user.id}/${crypto.randomUUID()}.${TYPES[contentType]}`
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentLength: size, ContentType: contentType }),
    // Without this the presigner leaves Content-Type unsigned, so any file type could be uploaded.
    { expiresIn: 60, signableHeaders: new Set(['content-type']) },
  )
  return json({ uploadUrl, key, publicUrl: `${publicBase}/${key}` })
})
