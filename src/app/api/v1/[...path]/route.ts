import { NextRequest } from "next/server";
import { executeBackendRequest, buildProxiedResponse } from "@/lib/server/backend-api";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function handle(req: NextRequest, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  const search = req.nextUrl.search;
  const subPath = `${path.join("/")}${search}`;

  const method = req.method;
  const material = path[0] === "learning" && path[1] === "sessions" && path[3] === "materials";
  const limit = 10 * 1024 * 1024;
  const tooLarge = () => Response.json({detail:"Tệp vượt quá 10 MiB."}, {status:413});
  if (material && Number(req.headers.get("content-length")) > limit) return tooLarge();
  const body = ["GET", "HEAD"].includes(method.toUpperCase())
    ? null
    : await req.arrayBuffer();

  if (material && body && body.byteLength > limit) return tooLarge();
  const backendRes = await executeBackendRequest(
    subPath,
    method,
    req.headers,
    body,
    material ? 60000 : undefined,
  );

  return buildProxiedResponse(backendRes);
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  return handle(req, ctx);
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  return handle(req, ctx);
}

export async function PUT(req: NextRequest, ctx: RouteContext) {
  return handle(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  return handle(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: RouteContext) {
  return handle(req, ctx);
}
