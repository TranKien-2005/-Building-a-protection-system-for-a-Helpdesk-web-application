import { query } from '../db/pool.js';
import { logger } from '../utils/logger.js';

/**
 * Ghi sự kiện vào audit_logs và log JSON (field `event`) cho giám sát.
 * Không bao giờ làm hỏng request chính nếu ghi log lỗi.
 */
export async function audit(req, action, { actorId, entityType, entityId, metadata = {} } = {}) {
  const actor = actorId ?? req?.user?.id ?? null;
  const ip = req?.ip ?? null;
  const userAgent = req?.get?.('user-agent') ?? null;
  logger.info(
    {
      event: action,
      user_id: actor,
      ip,
      entity_type: entityType,
      entity_id: entityId,
      ...metadata,
    },
    `audit:${action}`,
  );
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, ip, user_agent, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        actor,
        action,
        entityType ?? null,
        entityId == null ? null : String(entityId),
        ip,
        userAgent,
        metadata,
      ],
    );
  } catch (err) {
    logger.error({ err: err.message, action }, 'Không ghi được audit_logs');
  }
}
