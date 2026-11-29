import { createRequestHandler } from "react-router";
import * as serverBuild from "virtual:react-router/server-build";

export default {
  async fetch(request: Request): Promise<Response> {
    const handleRequest = createRequestHandler(serverBuild, "production");
    return handleRequest(request);
  },
};
