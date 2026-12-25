# Prepares the local bucket for uploads, for docker-compose.dev.yml and compose.e2e.yml.
# Production gets the same CORS rule and policy once by hand (phase 6). Safe to run again.
set -eu

aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || aws s3api create-bucket --bucket "$BUCKET"

# The dashboard uploads straight to the bucket with a presigned PUT.
aws s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration "{
  \"CORSRules\": [{
    \"AllowedOrigins\": [\"$DASHBOARD_ORIGIN\"],
    \"AllowedMethods\": [\"PUT\", \"GET\", \"HEAD\"],
    \"AllowedHeaders\": [\"*\"],
    \"ExposeHeaders\": [\"ETag\"],
    \"MaxAgeSeconds\": 3600
  }]
}"

# Variants end in .webp, link previews in .jpg; both are public. Originals have no extension and
# stay private.
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "{
  \"Version\": \"2012-10-17\",
  \"Statement\": [{
    \"Sid\": \"PublicVariants\",
    \"Effect\": \"Allow\",
    \"Principal\": \"*\",
    \"Action\": [\"s3:GetObject\"],
    \"Resource\": [\"arn:aws:s3:::$BUCKET/*.webp\", \"arn:aws:s3:::$BUCKET/*.jpg\"]
  }]
}"

echo "s3_ready bucket=$BUCKET"
