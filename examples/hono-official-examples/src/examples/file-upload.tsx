import { Hono } from "hono"
import { client, event, post, reply, read, state } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const maxFileBytes = 1024 * 1024

// Datastar binds a file input as a list of { name, mime, contents }, contents base64 encoded.
const byteLength = (base64: string): number =>
  Math.floor((base64.length * 3) / 4) - (base64.match(/=*$/)?.[0].length ?? 0)

const UploadedFile = z.object({
  name: z.string(),
  mime: z.string(),
  contents: z
    .string()
    .refine((contents) => byteLength(contents) < maxFileBytes, "Each file must be less than 1 MiB.")
})

type UploadedFile = z.infer<typeof UploadedFile>

const Upload = z.object({ files: z.array(UploadedFile) })

const upload = state<{ files: UploadedFile[] }, "upload">("upload", { files: [] })

const UploadResult = ({ files = [] }: { files?: readonly UploadedFile[] }) => (
  <div
    id="file-upload-result"
    class="event-output"
  >
    {files.length === 0 ? (
      <span>No files uploaded yet.</span>
    ) : (
      <ul>
        {files.map((file) => (
          <li>
            <strong>{file.name}</strong> ({file.mime || "unknown type"}, {byteLength(file.contents)}{" "}
            bytes)
          </li>
        ))}
      </ul>
    )}
  </div>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="File Upload"
      slug="file_upload"
      summary="Binds file inputs into Datastar signals and posts the encoded file list."
      source="https://data-star.dev/examples/file_upload"
    >
      <div
        class="stack"
        data-signals={upload}
      >
        <label>
          <span>Pick anything less than 1 MiB</span>
          <input
            type="file"
            multiple
            data-bind={upload.refs.files}
            data-on:change={upload.errors.files.set("")}
          />
        </label>
        <small
          class="field-error"
          style="display: none"
          data-show={upload.errors.files}
          data-text={upload.errors.files}
        ></small>
        <small
          class="field-error"
          style="display: none"
          data-show={upload.errors._form}
          data-text={upload.errors._form}
        ></small>
        <button
          class="warning"
          data-attr:disabled={client([upload], ({ $ }) => $.upload.files.length === 0)}
          data-on:click={post("/examples/file_upload")}
        >
          Submit
        </button>
        <UploadResult />
      </div>
    </ExampleLayout>,
    {
      title: "File Upload - Datastar Kit",
      head: pageHead()
    }
  )
)

example.post("/", async (c) => {
  const result = await read.validate(c.req.raw, upload, Upload)
  if (result.issues) return reply.signals(upload.invalid(result.issues))

  // Not reset(): a file input ignores its signal, so clearing the signal would leave the chosen
  // files on screen with nothing to send.
  return reply.stream([
    event.signals(upload.invalid([])),
    event.patch(<UploadResult files={result.value.files} />)
  ])
})
