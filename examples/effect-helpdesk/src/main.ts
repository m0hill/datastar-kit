import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Config, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { createServer } from "node:http"
import { routes } from "./routes.js"
import { TicketsInMemory } from "./tickets.js"

const server = HttpRouter.serve(routes).pipe(
  Layer.provide(TicketsInMemory),
  Layer.provide(
    NodeHttpServer.layerConfig(createServer, {
      port: Config.Port("PORT").pipe(Config.withDefault(3000))
    })
  )
)

NodeRuntime.runMain(Layer.launch(server))
