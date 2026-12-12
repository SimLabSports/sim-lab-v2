import 'server-only';
import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import type {NextRequest} from 'next/server';
import {authorized,adminConfigured} from '../server/admin-auth';
export function analyticsReadToken(){if(!adminConfigured())throw Error('Administrator credential is not configured.');return createHmac('sha256',process.env.SIMLAB_ADMIN_TOKEN!).update('simlab.analytics.v2.read-only.v1').digest('hex');}
export function analyticsReadAuthorized(request:NextRequest){if(authorized(request))return true;const token=request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!token||!adminConfigured())return false;return timingSafeEqual(createHash('sha256').update(token).digest(),createHash('sha256').update(analyticsReadToken()).digest());}
