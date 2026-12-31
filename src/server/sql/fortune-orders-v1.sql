-- Fortune 전용 확장 스키마. 다른 서비스의 기존 테이블·파일을 변경하지 않는다.
CREATE SCHEMA IF NOT EXISTS fortune_commerce;
CREATE TABLE IF NOT EXISTS fortune_commerce.orders (
  id TEXT PRIMARY KEY CHECK (id ~ '^fortune_[a-f0-9-]{36}$'),
  owner_hash TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('sandbox', 'live')),
  client_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'PAID', 'CANCELLED', 'REVIEW')),
  amount INTEGER NOT NULL CONSTRAINT orders_amount_positive CHECK (amount > 0),
  created_at BIGINT NOT NULL,
  tid TEXT,
  record JSONB NOT NULL CHECK (jsonb_typeof(record) = 'object'),
  CHECK (status <> 'PAID' OR tid IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS orders_owner_created_idx ON fortune_commerce.orders (owner_hash, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS orders_shop_tid_idx ON fortune_commerce.orders (mode, client_id, tid) WHERE tid IS NOT NULL;

-- 초기 배포에서 단건 금액만 허용하던 제약을 기존 주문을 보존하면서 교체한다.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'fortune_commerce.orders'::regclass AND conname = 'orders_amount_check') THEN
    ALTER TABLE fortune_commerce.orders DROP CONSTRAINT orders_amount_check,
      ADD CONSTRAINT orders_amount_positive CHECK (amount > 0);
  END IF;
END $$;

-- 선택권 묶음: 결제 후 등록한 사람별 3종 풀이. 주문 원문(record)은 결제 이후 바꾸지 않는다.
CREATE TABLE IF NOT EXISTS fortune_commerce.order_members (
  order_id TEXT NOT NULL REFERENCES fortune_commerce.orders (id),
  position INTEGER NOT NULL CHECK (position > 0),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 12),
  content TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (order_id, position)
);

-- 선택권 등록 이후 조언 이력 대조 전용. 구판은 지문을 추정하거나 채우지 않는다.
ALTER TABLE fortune_commerce.order_members ADD COLUMN IF NOT EXISTS named_key TEXT;
