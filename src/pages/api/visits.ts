import type { APIRoute } from 'astro';
import { kv } from '@vercel/kv';

export const prerender = false;

const PRODUCTION_ORIGIN = 'https://hrisnkr.com';
const PRODUCTION_HOSTS = new Set(['hrisnkr.com', 'www.hrisnkr.com']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function isProjectDeploymentHost(hostname: string): boolean {
	// This project's own Vercel deployment hosts (production + branch
	// previews + per-deployment URLs), all under the team slug.
	return (
		hostname.startsWith('portfolio-') &&
		hostname.endsWith('-haris-projects-db172350.vercel.app')
	);
}

function isAllowedSource(request: Request): boolean {
	const source = request.headers.get('origin') ?? request.headers.get('referer');
	if (!source) return true;

	try {
		const url = new URL(source);
		if (PRODUCTION_HOSTS.has(url.hostname)) return url.protocol === 'https:';
		if (isProjectDeploymentHost(url.hostname)) return url.protocol === 'https:';
		if (import.meta.env.DEV && LOCAL_HOSTS.has(url.hostname)) {
			return url.protocol === 'http:' || url.protocol === 'https:';
		}
		return false;
	} catch {
		return false;
	}
}

function responseHeaders(request: Request): HeadersInit {
	const origin = request.headers.get('origin');
	let allowOrigin = PRODUCTION_ORIGIN;

	if (origin) {
		try {
			const url = new URL(origin);
			if (PRODUCTION_HOSTS.has(url.hostname) && url.protocol === 'https:') {
				allowOrigin = url.origin;
			} else if (
				import.meta.env.DEV &&
				LOCAL_HOSTS.has(url.hostname) &&
				(url.protocol === 'http:' || url.protocol === 'https:')
			) {
				allowOrigin = url.origin;
			}
		} catch {
			allowOrigin = PRODUCTION_ORIGIN;
		}
	}

	return {
		'Content-Type': 'application/json',
		'Cache-Control': 'no-store',
		'Access-Control-Allow-Origin': allowOrigin,
		Vary: 'Origin',
	};
}

function jsonResponse(request: Request, body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: responseHeaders(request),
	});
}

export const GET: APIRoute = async ({ request }) => {
	try {
		const count = await kv.get<number>('visits');
		return jsonResponse(request, { count: count ?? 0 });
	} catch {
		return jsonResponse(request, { count: null }, 503);
	}
};

export const POST: APIRoute = async ({ request }) => {
	if (!isAllowedSource(request)) {
		return jsonResponse(request, { count: null }, 403);
	}

	try {
		const count = await kv.incr('visits');
		return jsonResponse(request, { count });
	} catch {
		return jsonResponse(request, { count: null }, 503);
	}
};

export const OPTIONS: APIRoute = async ({ request }) => {
	if (!isAllowedSource(request)) {
		return jsonResponse(request, { count: null }, 403);
	}

	const headers = new Headers(responseHeaders(request));
	headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
	headers.set('Access-Control-Allow-Headers', 'Content-Type');
	return new Response(null, { status: 204, headers });
};
