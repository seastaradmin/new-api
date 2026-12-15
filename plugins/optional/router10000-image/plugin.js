// Share the existing OpenAI channel without claiming its synchronous routes.
const ROUTER = "https://10000router.com";
const GENERATE = "/v1/images/generations/async";
const EDIT = "/v1/images/edits/async";
const TASKS = "/v1/images/tasks/";
// 10000Router uses the New API task endpoint for image results too.
const ROUTER_TASKS = "/v1/video/generations/";
const MODELS = [];
for (const family of ["gpt-image-2", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]) {
  for (const size of ["1k", "2k", "4k"]) MODELS.push(family + "-" + size);
}

export const meta = {
  apiVersion: 1,
  key: "router10000-image",
  name: "10000Router Images",
  description: { en: "Asynchronous GPT Image generation and editing via 10000Router", zh: "通过 10000Router 异步生成和编辑图片" },
  version: "1.0.0",
  author: { name: "Farlux" },
  baseUrl: ROUTER,
  channelTypes: [1],
  auth: "api_key",
  models: MODELS,
  fetchMode: "per_task",
  routes: [
    { method: "POST", path: GENERATE, type: "submit", decode: "generate", render: "submitted" },
    { method: "POST", path: EDIT, type: "submit", decode: "edit", render: "submitted" },
    { method: "GET", path: TASKS + ":task_id", type: "query", render: "status" },
  ],
  channelConfig: {
    type: "object",
    properties: {
      pollPath: {
        type: "string",
        title: { en: "Fallback polling path", zh: "备用查询路径" },
        description: {
          en: "Optional path with {task_id} when poll_url and Location are absent. Defaults to /v1/video/generations/{task_id} for 10000Router task replies",
          zh: "未返回查询地址时可指定包含 {task_id} 的路径。10000Router 的任务回包默认使用 /v1/video/generations/{task_id}",
        },
      },
    },
  },
  usageSchema: {
    image_count: {
      type: "number", unit: "count", unitLabel: { en: "image", zh: "张" },
      description: { en: "Image generation unit price", zh: "图片生成单价" },
    },
  },
};

// MaxTaskArtifacts limits how many independent downloads the gateway can publish.
const MAX_ARTIFACTS = 64;
const MAX_IMAGE_N = 128; // relaykit/dto.MaxImageN
const FIELDS = ["model", "prompt", "n", "size", "aspect_ratio", "quality", "background", "style", "output_format",
  "response_format", "output_compression", "moderation", "input_fidelity", "user"];

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function count(value) {
  if (value === undefined) return 1;
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) value = Number(value);
  if (!Number.isInteger(value) || value < 1 || value > MAX_ARTIFACTS) throw new Error("invalid image count");
  return value;
}

function parameters(input, model) {
  if (!MODELS.includes(model)) throw new Error("unsupported image model");
  if (!input || !text(input.prompt)) throw new Error("prompt is required");
  const body = { model: model, n: count(input.n) };
  for (const name of Object.keys(input)) {
    if (name === "model" || name === "n") continue;
    if (!FIELDS.includes(name) || !["string", "number"].includes(typeof input[name])) throw new Error("unsupported image parameter");
    body[name] = input[name];
  }
  return body;
}

function editFiles(files) {
  let images = 0;
  let masks = 0;
  for (const file of files) {
    if (!file.ref || !file.size) throw new Error("empty image upload");
    if (file.field === "image" || file.field === "image[]") images++;
    else if (file.field === "mask") masks++;
    else throw new Error("unexpected file field");
  }
  if (!images || masks > 1) throw new Error("image edits require input images and at most one mask");
  return files;
}

function intent(action, input) {
  const body = parameters(input, text(input && input.model));
  return { kind: "submit", model: body.model, action: action, requestBody: body };
}

export const native = {
  generate(ctx) {
    if (ctx.body.kind !== "json") throw new Error("JSON image request required");
    return intent("image_generation", ctx.body.value);
  },
  edit(ctx) {
    const body = ctx.body;
    if (body.kind !== "multipart") throw new Error("multipart image edit required");
    editFiles(body.files || []);
    const input = {};
    for (const name of Object.keys(body.fields)) {
      if (!FIELDS.includes(name) || body.fields[name].length !== 1) throw new Error("unknown or repeated form field");
      input[name] = body.fields[name][0];
    }
    return intent("image_edit", input);
  },
  submitted(ctx, task) {
    const path = TASKS + task.task_id;
    return {
      __status: 202, __headers: { Location: path, "Retry-After": "3" },
      __body: { task_id: task.task_id, status: "queued", poll_url: path },
    };
  },
  status(ctx, task) {
    const output = { task_id: task.task_id, status: "queued" };
    if (task.status === "IN_PROGRESS") output.status = "processing";
    if (task.status === "FAILURE") {
      output.status = "failed";
      output.error = { message: "Image task failed" };
    }
    if (task.status === "SUCCESS") {
      const images = outputs(task.data);
      const data = images.urls.map((_, i) => {
        const artifact = ctx.artifacts["image-" + (i + 1)];
        if (!artifact || !artifact.url) throw new Error("gateway image download URL unavailable");
        return { url: artifact.url };
      });
      for (const value of images.inline.slice(data.length)) data.push({ b64_json: value });
      if (!data.length) throw new Error("image result missing");
      output.status = "completed";
      output.result = { data: data };
    }
    return output;
  },
};

function origin(ctx) {
  const base = text(ctx.baseUrl).replace(/\/(v1\/?)?$/, "");
  if (base !== ROUTER) throw new Error("10000Router image channel required");
  return base;
}

function headers(ctx) {
  if (!text(ctx.apiKey)) throw new Error("missing image channel key");
  return { Authorization: "Bearer " + ctx.apiKey, Accept: "application/json" };
}

export function buildSubmitRequest(ctx) {
  const edit = ctx.action === "image_edit";
  if (!edit && ctx.action !== "image_generation") throw new Error("invalid image action");
  const body = parameters(ctx.requestBody, ctx.upstreamModel || ctx.model);
  configuredPath(ctx, "check");
  const req = { method: "POST", url: origin(ctx) + (edit ? EDIT : GENERATE), headers: headers(ctx) };
  if (edit) {
    req.bodyType = "multipart";
    req.parts = Object.keys(body).map(name => ({ name: name, value: String(body[name]) }));
    for (const file of editFiles(ctx.files || [])) req.parts.push({ name: file.field, fileRef: file.ref, filename: file.filename });
  } else {
    req.headers["Content-Type"] = "application/json";
    req.body = body;
  }
  return req;
}

export function extractUsage(ctx) {
  return { image_count: count(ctx.requestBody.n) };
}

// Store only a path tied to this task. Never replay a URL's credentials or an
// arbitrary query string with the channel key. Revalidate persisted state too.
function safePath(ctx, value, id) {
  const base = origin(ctx);
  let path = text(value);
  if (path.startsWith(base + "/")) path = path.slice(base.length);
  if (path.length > 2048 || !/^\/[A-Za-z0-9_~.-]+(\/[A-Za-z0-9_~.-]+)*\/?(\?(task_id|id)=[A-Za-z0-9_-]+)?$/.test(path)) return "";
  const parts = path.split("?");
  const segments = parts[0].split("/");
  if (segments.includes(".") || segments.includes("..")) return "";
  if (parts[1]) return parts[1].split("=")[1] === id ? path : "";
  return segments.includes(id) ? path : "";
}

function configuredPath(ctx, id) {
  const template = text((ctx.config || {}).pollPath);
  if (!template) return "";
  const path = safePath(ctx, template.replace("{task_id}", id), id);
  if (!template.startsWith("/") || !template.includes("{task_id}") || !path) throw new Error("invalid channel pollPath");
  return path;
}

function payload(body) {
  const data = body && body.data;
  return data && !Array.isArray(data) && (data.task_id || data.id || data.status) ? data : body || {};
}

function taskId(body) {
  return text(body.task_id) || text(body.id);
}

export function parseSubmitResponse(ctx, resp) {
  const body = payload(resp.body);
  const routerID = body.code === "success" ? text(body.data) : "";
  if (routerID && !/^task_[A-Za-z0-9]{32}$/.test(routerID)) throw new Error("invalid router image task ID");
  const id = routerID || taskId(body);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error("missing or invalid image task ID");
  const h = resp.headers || {};
  const location = (h.Location || h.location || [])[0];
  const path = safePath(ctx, body.poll_url || resp.body.poll_url, id) || safePath(ctx, location, id) ||
    configuredPath(ctx, id) || (routerID ? ROUTER_TASKS + id : "");
  // The upstream has accepted a billable job. Keep its ID even if an operator
  // must provide the fallback path before the next poll.
  return { taskId: id, taskData: { status: "queued" }, state: { pollPath: path } };
}

export function buildQueryRequest(ctx) {
  const path = safePath(ctx, (ctx.state || {}).pollPath, ctx.taskId) || configuredPath(ctx, ctx.taskId);
  if (!path) throw new Error("image task accepted without a usable poll URL, configure pollPath");
  return { method: "GET", url: origin(ctx) + path, headers: headers(ctx) };
}

function imageURL(value) {
  const url = text(value);
  return /^https:\/\/[^\s/?#@]+(\/[^\s]*)?$/i.test(url) ? url : "";
}

function outputs(body) {
  const job = payload(body);
  const result = job.result || job;
  const data = Array.isArray(result.data) ? result.data : [result.data];
  const urls = [];
  const inline = [];
  for (const entry of data) {
    if (!entry) continue;
    const url = imageURL(entry.url);
    if (url) urls.push(url);
    if (text(entry.b64_json)) inline.push(entry.b64_json);
  }
  const first = imageURL(job.result_url) || imageURL(job.image_url);
  if (!urls.length && !inline.length && first) urls.push(first);
  // Some OpenAI-compatible replies split a single image across URL and Base64 entries.
  return { urls: urls, inline: inline, count: Math.max(urls.length, inline.length), usage: result.usage || job.usage || {} };
}

export function parseTaskResult(ctx, body) {
  const job = payload(body);
  if (taskId(job) && taskId(job) !== ctx.taskId) return { status: "UNKNOWN", reason: "image task ID mismatch" };
  const status = text(job.status).toLowerCase();
  if (["queued", "pending", "submitted"].includes(status)) return { status: "QUEUED" };
  if (["processing", "running", "in_progress"].includes(status)) return { status: "IN_PROGRESS" };
  if (["failed", "failure", "cancelled", "canceled", "expired"].includes(status)) {
    return { status: "FAILURE", reason: "Image task " + status };
  }
  if (["completed", "succeeded", "success"].includes(status)) {
    const images = outputs(body);
    if (images.count && images.count <= MAX_ARTIFACTS) return { status: "SUCCESS", progress: "100%" };
    return { status: "UNKNOWN", reason: "image task has no usable result" };
  }
  return { status: "UNKNOWN", reason: "unrecognized image task status" };
}

export function extractUsageOnComplete(task, result, body) {
  if (result.status !== "SUCCESS") return {};
  const images = outputs(body);
  const reported = images.usage.image_count ?? images.usage.output_image_count;
  if (!images.count || images.count > MAX_IMAGE_N || (reported !== undefined && reported !== images.count)) return {};
  return { image_count: images.count };
}

export function listArtifacts(task) {
  if (task.status !== "SUCCESS") return [];
  return outputs(task.data).urls.map((_, i) => ({ key: "image-" + (i + 1), type: "image" }));
}

export function buildContentRequest(ctx) {
  const id = taskId(payload(ctx.data));
  if (id && id !== ctx.upstreamTaskId) throw new Error("image task ID mismatch");
  const urls = outputs(ctx.data).urls;
  const url = urls.find((_, i) => ctx.artifactKey === "image-" + (i + 1));
  if (!url) throw new Error("artifact_not_found");
  return { method: ctx.clientRequest.method, url: url, credentialless: true };
}
