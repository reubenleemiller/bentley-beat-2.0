import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  if (process.env.DEMO_MODE === 'true') return NextResponse.next();
  if (request.nextUrl.pathname.startsWith('/api/auth') || request.nextUrl.pathname.startsWith('/api/invitations/') || request.nextUrl.pathname === '/api/site-settings' || request.nextUrl.pathname === '/api/site-logo' || request.nextUrl.pathname === '/api/favicon' || request.nextUrl.pathname === '/login' || request.nextUrl.pathname === '/reset-password' || request.nextUrl.pathname === '/offline' || request.nextUrl.pathname.startsWith('/invite/') || request.nextUrl.pathname.startsWith('/_next') || request.nextUrl.pathname === '/favicon.ico') return NextResponse.next();
  if (!request.cookies.has('staffroom_session')) return NextResponse.redirect(new URL('/login', request.url));
  return NextResponse.next();
}

export const config = { matcher: ['/((?!.*\\..*).*)'] };
