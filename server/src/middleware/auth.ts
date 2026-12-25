import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../infrastructure/db';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-dev-secret-do-not-use-in-prod';
const JWT_EXPIRES_IN = '8h';

export interface JwtPayload {
  id: string;
  username: string;
  role: string;
}

// 扩展 Express Request，注入解析后的用户身份
export interface AuthRequest extends Request {
  user?: JwtPayload;
}

/**
 * 签发 JWT 令牌（有效期 8 小时）
 */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * 校验 JWT 令牌并同步数据库最新角色与状态（供 HTTP 中间件与 WebSocket 握手复用）
 */
export function verifyToken(token: string): { user?: JwtPayload; error?: string; statusCode?: number } {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;

    // 实时同步数据库中用户的最新角色与启用状态，解决提权后 Token 角色滞后及已删账号残留问题
    const liveUser = db.getUserById(decoded.id);
    if (!liveUser) {
      return { error: '用户账号不存在或已被删除，请重新登录', statusCode: 401 };
    }
    if (liveUser.status === 'DISABLED') {
      return { error: '您的账号已被停用，请联系系统管理员', statusCode: 403 };
    }
    return {
      user: {
        id: liveUser.id,
        username: liveUser.username,
        role: liveUser.role
      }
    };
  } catch (e: any) {
    const msg = e.name === 'TokenExpiredError'
      ? '登录会话已过期（8小时），请重新登录'
      : '认证令牌无效，请重新登录';
    return { error: msg, statusCode: 401 };
  }
}

/**
 * JWT 身份认证中间件
 * 从 Authorization: Bearer <token> 头部提取并验证令牌，并实时同步数据库中最新角色与状态
 */
export function authenticate(req: AuthRequest, res: Response, next: NextFunction): any {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未提供认证令牌，请先登录' });
  }

  const token = authHeader.split(' ')[1];
  const result = verifyToken(token);
  if (!result.user) {
    return res.status(result.statusCode || 401).json({ success: false, message: result.error });
  }

  req.user = result.user;
  next();
}

/**
 * 角色权限校验中间件（需在 authenticate 之后使用）
 * @param roles 允许访问的角色列表
 */
export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): any => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: '未认证' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `权限不足，此操作需要 [${roles.join(' / ')}] 角色`
      });
    }
    next();
  };
}
