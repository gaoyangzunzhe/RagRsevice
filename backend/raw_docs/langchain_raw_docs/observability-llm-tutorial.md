> ## Documentation Index
> Fetch the complete documentation index at: https://docs.langchain.com/llms.txt
> Use this file to discover all available pages before exploring further.

# Trace an LLM application tutorial

> Add LangSmith observability to an LLM application across prototyping, beta testing, and production.

In this tutorial, you will build a customer support chatbot using retrieval-augmented generation (RAG) and add LangSmith observability at each stage of development, from early prototyping through production.

By the end, you will know how to:

* Trace individual LLM calls and full application pipelines.
* Collect and query user feedback.
* Log metadata and use it for filtering and A/B testing.
* Use monitoring dashboards to track production performance.

The application will retrieve relevant documentation snippets and use them to answer user questions. The retriever is mocked in this tutorial; in a real application you would replace it with a vector search or similar.

## Prerequisites

Before you begin, make sure you have:

* **A LangSmith account**: Sign up or log in at [smith.langchain.com](https://smith.langchain.com).
* **A LangSmith API key**: Follow the [Create an API key](/langsmith/create-account-api-key) guide.
* **An OpenAI API key**: Generate this from the [OpenAI dashboard](https://platform.openai.com/account/api-keys).
* **LangSmith CLI** (optional): Install to inspect traces from the terminal. For instructions, refer to [LangSmith CLI](/langsmith/langsmith-cli).

Install the required packages:

<CodeGroup>
  ```bash Python theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  pip install langsmith openai
  ```

  ```bash TypeScript theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  npm install langsmith openai
  npm install -D typescript tsx
  ```
</CodeGroup>

## Prototyping

Having observability set up from the start lets you iterate faster. You can see exactly what is being sent to the model, what is coming back, and where time is being spent, without adding print statements or running a debugger.

### Set up your environment

Set the following environment variables in your shell:

```bash theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
export LANGSMITH_TRACING=true
export LANGSMITH_API_KEY="<your-api-key>"
export OPENAI_API_KEY="<your-openai-api-key>"
```

To send traces to a specific project, use the [`LANGSMITH_PROJECT` environment variable](/langsmith/log-traces-to-project). If this is not set, LangSmith will create a default tracing project automatically on trace ingestion.

<Note>
  You may see these variables referenced as `LANGCHAIN_*` in other places. Both work, but `LANGSMITH_TRACING` and `LANGSMITH_API_KEY` are the recommended names.
</Note>

### Trace LLM calls

Start by tracing your OpenAI calls, where the model is actually invoked. This gives you immediate visibility into the prompts your app sends and the responses the model returns.

Wrap the OpenAI client with [`wrap_openai`](https://reference.langchain.com/python/langsmith/wrappers/_openai/wrap_openai) (Python) or [`wrapOpenAI`](https://reference.langchain.com/javascript/langsmith/wrappers/wrapOpenAI) (TypeScript). Create a file called `app.py` (or `app.ts`) with the following code:

<CodeGroup>
  ```python Python theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  from openai import OpenAI
  from langsmith.wrappers import wrap_openai

  client = wrap_openai(OpenAI())

  docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ]

  def retriever(query: str) -> list[str]:
      return docs

  def support_bot(question: str) -> str:
      context = retriever(question)
      system_message = (
          "You are a helpful customer support agent. "
          "Answer using only the information provided below:\n\n"
          + "\n".join(context)
      )
      response = client.chat.completions.create(
          model="gpt-5.4-mini",
          messages=[
              {"role": "system", "content": system_message},
              {"role": "user", "content": question},
          ],
      )
      return response.choices[0].message.content

  if __name__ == "__main__":
      print(support_bot("How many users can I have on the Starter plan?"))
  ```

  ```typescript TypeScript theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  import OpenAI from "openai";
  import { wrapOpenAI } from "langsmith/wrappers";

  const client = wrapOpenAI(new OpenAI());

  const docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ];

  function retriever(query: string): string[] {
      return docs;
  }

  async function supportBot(question: string): Promise<string> {
      const context = retriever(question);
      const systemMessage =
          "You are a helpful customer support agent. " +
          "Answer using only the information provided below:\n\n" +
          context.join("\n");
      const response = await client.chat.completions.create({
          model: "gpt-5.4-mini",
          messages: [
              { role: "system", content: systemMessage },
              { role: "user", content: question },
          ],
      });
      return response.choices[0].message?.content ?? "";
  }

  (async () => {
      console.log(await supportBot("How many users can I have on the Starter plan?"));
  })();
  ```
</CodeGroup>

Calling `support_bot("How many users can I have on the Starter plan?")` produces a trace of the OpenAI call.

### Trace the whole pipeline

Tracing the LLM call is useful, but tracing the full pipeline (including retrieval) gives you a complete overview of your application's behavior. Add [`@traceable`](https://reference.langchain.com/python/langsmith/run_helpers/traceable) (Python) or [`traceable`](https://reference.langchain.com/javascript/langsmith/traceable) (TypeScript) to the main function:

<CodeGroup>
  ```python Python theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  from openai import OpenAI
  from langsmith import traceable
  from langsmith.wrappers import wrap_openai

  client = wrap_openai(OpenAI())

  docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ]

  def retriever(query: str) -> list[str]:
      return docs

  @traceable  # [!code highlight]
  def support_bot(question: str) -> str:
      context = retriever(question)
      system_message = (
          "You are a helpful customer support agent. "
          "Answer using only the information provided below:\n\n"
          + "\n".join(context)
      )
      response = client.chat.completions.create(
          model="gpt-5.4-mini",
          messages=[
              {"role": "system", "content": system_message},
              {"role": "user", "content": question},
          ],
      )
      return response.choices[0].message.content

  if __name__ == "__main__":
      print(support_bot("How many users can I have on the Starter plan?"))
  ```

  ```typescript TypeScript theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  import OpenAI from "openai";
  import { wrapOpenAI } from "langsmith/wrappers";
  import { traceable } from "langsmith/traceable";

  const client = wrapOpenAI(new OpenAI());

  const docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ];

  function retriever(query: string): string[] {
      return docs;
  }

  const supportBot = traceable(async function supportBot(question: string): Promise<string> {  // [!code highlight]
      const context = retriever(question);
      const systemMessage =
          "You are a helpful customer support agent. " +
          "Answer using only the information provided below:\n\n" +
          context.join("\n");
      const response = await client.chat.completions.create({
          model: "gpt-5.4-mini",
          messages: [
              { role: "system", content: systemMessage },
              { role: "user", content: question },
          ],
      });
      return response.choices[0].message?.content ?? "";
  });  // [!code highlight]

  (async () => {
      console.log(await supportBot("How many users can I have on the Starter plan?"));
  })();
  ```
</CodeGroup>

Calling `support_bot("How many users can I have on the Starter plan?")` now produces a trace of the full RAG pipeline.

<img className="block dark:hidden" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/trace-whole-pipeline.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=158b82743e86bc48be7ccbd2ddf79e4a" alt="LangSmith UI showing a trace with an outer application span and a nested LLM call span." width="2502" height="1244" data-path="langsmith/images/trace-whole-pipeline.png" />

<img className="hidden dark:block" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/trace-whole-pipeline-dark.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=3aab7ffdd51cee1beefa5d02d8d0c871" alt="LangSmith UI showing a trace with an outer application span and a nested LLM call span." width="2518" height="1214" data-path="langsmith/images/trace-whole-pipeline-dark.png" />

### Check your traces from the terminal

If you installed the [LangSmith CLI](/langsmith/langsmith-cli), list recent traces for your project without opening the UI:

```bash theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
langsmith trace list --project <your-project> --limit 5
```

To view the full run hierarchy and inputs/outputs for a specific trace:

```bash theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
langsmith trace get <trace-id> --full
```

## Beta testing

Once your app is working well in prototyping, you release it to a small group of real users. At this stage, you often don't know exactly how users will interact with your app, so you need richer observability. You want to understand not just what the app did, but how users responded to it.

### Collect feedback

Linking [user feedback](/langsmith/attach-user-feedback) to specific traces lets you identify which responses were helpful or unhelpful. Update `app.py` (or `app.ts`) from the previous step to add a run ID to each call and attach a score afterward:

<CodeGroup>
  ```python Python theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  from openai import OpenAI
  from langsmith import traceable, Client, uuid7  # [!code highlight]
  from langsmith.wrappers import wrap_openai

  client = wrap_openai(OpenAI())

  docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ]

  def retriever(query: str) -> list[str]:
      return docs

  @traceable
  def support_bot(question: str) -> str:
      context = retriever(question)
      system_message = (
          "You are a helpful customer support agent. "
          "Answer using only the information provided below:\n\n"
          + "\n".join(context)
      )
      response = client.chat.completions.create(
          model="gpt-5.4-mini",
          messages=[
              {"role": "system", "content": system_message},
              {"role": "user", "content": question},
          ],
      )
      return response.choices[0].message.content

  if __name__ == "__main__":
      run_id = str(uuid7())  # [!code highlight]
      support_bot(  # [!code highlight]
          "How many users can I have on the Starter plan?",  # [!code highlight]
          langsmith_extra={"run_id": run_id},  # [!code highlight]
      )  # [!code highlight]
      ls_client = Client()  # [!code highlight]
      ls_client.create_feedback(run_id, key="user-score", score=1.0)  # [!code highlight]
  ```

  ```typescript TypeScript theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  import OpenAI from "openai";
  import { wrapOpenAI } from "langsmith/wrappers";
  import { traceable, getCurrentRunTree } from "langsmith/traceable"; // [!code highlight]
  import { Client } from "langsmith"; // [!code highlight]

  const client = wrapOpenAI(new OpenAI());

  const docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ];

  function retriever(query: string): string[] {
      return docs;
  }

  let capturedRunId: string; // [!code highlight]

  const supportBot = traceable(async function supportBot(question: string): Promise<string> {
      capturedRunId = getCurrentRunTree().id; // [!code highlight]
      const context = retriever(question);
      const systemMessage =
          "You are a helpful customer support agent. " +
          "Answer using only the information provided below:\n\n" +
          context.join("\n");
      const response = await client.chat.completions.create({
          model: "gpt-5.4-mini",
          messages: [
              { role: "system", content: systemMessage },
              { role: "user", content: question },
          ],
      });
      return response.choices[0].message?.content ?? "";
  });

  (async () => {
      await supportBot("How many users can I have on the Starter plan?"); // [!code highlight]
      const lsClient = new Client(); // [!code highlight]
      await lsClient.createFeedback(capturedRunId, "user-score", { score: 1.0 }); // [!code highlight]
      await lsClient.flush(); // [!code highlight]
  })();
  ```
</CodeGroup>

<Note>
  In production, these two pieces would live in separate locations: the `support_bot` call with `run_id` stays in your app, and `create_feedback` moves to whichever endpoint receives user feedback (for example, a `/feedback` API route). The `run_id` is passed from one to the other so the feedback can be linked to the correct trace.
</Note>

The feedback appears in the **Feedback** tab when you inspect the run in the UI. You can then filter runs by feedback score using the filtering controls in the **Runs** table.

### Log metadata

[Metadata](/langsmith/add-metadata-tags) lets you tag runs with attributes useful for filtering and comparison. For example, which model version was used or which user made the request.

The following example traces both the retriever (with `run_type="retriever"`) and the main function (with a `metadata` attribute for the model name):

<CodeGroup>
  ```python Python theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  from openai import OpenAI
  from langsmith import traceable
  from langsmith.wrappers import wrap_openai

  client = wrap_openai(OpenAI())

  docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ]

  @traceable(run_type="retriever")  # [!code highlight]
  def retriever(query: str) -> list[str]:
      return docs

  @traceable(metadata={"llm": "gpt-5.4-mini"})  # [!code highlight]
  def support_bot(question: str) -> str:
      context = retriever(question)
      system_message = (
          "You are a helpful customer support agent. "
          "Answer using only the information provided below:\n\n"
          + "\n".join(context)
      )
      response = client.chat.completions.create(
          model="gpt-5.4-mini",
          messages=[
              {"role": "system", "content": system_message},
              {"role": "user", "content": question},
          ],
      )
      return response.choices[0].message.content

  if __name__ == "__main__":
      support_bot("How many users can I have on the Starter plan?")
  ```

  ```typescript TypeScript theme={"theme":{"light":"catppuccin-latte","dark":"catppuccin-mocha"}}
  import OpenAI from "openai";
  import { wrapOpenAI } from "langsmith/wrappers";
  import { traceable } from "langsmith/traceable";

  const client = wrapOpenAI(new OpenAI());

  const docs = [
      "Acme Cloud supports unlimited users on Enterprise plans. Starter plans are limited to 5 users.",
      "To reset your password, click 'Forgot password' on the login page and follow the instructions sent to your email.",
      "API rate limits are 1,000 requests per hour on the Starter plan and 10,000 requests per hour on Enterprise.",
  ];

  const retriever = traceable(  // [!code highlight]
      function retriever(query: string): string[] {  // [!code highlight]
          return docs;  // [!code highlight]
      },  // [!code highlight]
      { run_type: "retriever" }  // [!code highlight]
  );  // [!code highlight]

  const supportBot = traceable(
      async function supportBot(question: string): Promise<string> {
          const context = await retriever(question);
          const systemMessage =
              "You are a helpful customer support agent. " +
              "Answer using only the information provided below:\n\n" +
              context.join("\n");
          const response = await client.chat.completions.create({
              model: "gpt-5.4-mini",
              messages: [
                  { role: "system", content: systemMessage },
                  { role: "user", content: question },
              ],
          });
          return response.choices[0].message?.content ?? "";
      },
      { metadata: { llm: "gpt-5.4-mini" } }  // [!code highlight]
  );

  (async () => {
      await supportBot("How many users can I have on the Starter plan?");
  })();
  ```
</CodeGroup>

Both metadata values appear on the trace. You can filter runs by metadata using the filtering controls in the **Runs** table.

## Production

With strong observability in place, you can confidently ship to production. In production, you have significantly more traffic and can't examine every trace individually. LangSmith provides monitoring tools to help you understand aggregate behavior and drill down when something looks wrong.

### Monitoring

In the UI sidebar, select **Monitoring**, then choose a tracing project from the dropdown at the top left. Charts display key metrics for the project over time, including trace count, latency, error rate, feedback scores, and costs. For more on available metrics and chart configuration, refer to [Dashboards](/langsmith/dashboards).

<img className="block dark:hidden" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/monitoring-page-light.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=43b082b4db51b58f74d98d4d99f747cc" alt="LangSmith UI showing the monitoring page with the trace count chart and available tabs." width="2856" height="1450" data-path="langsmith/images/monitoring-page-light.png" />

<img className="hidden dark:block" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/monitoring-page-dark.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=a5bbd0dd8f6c026cb50dabb059d4b737" alt="LangSmith UI showing the monitoring page with the trace count chart and available tabs." width="2836" height="1442" data-path="langsmith/images/monitoring-page-dark.png" />

### A/B testing

<Note>
  Group-by functionality requires at least two different values for a given metadata key.
</Note>

Because you have been logging the `llm` metadata attribute, you can group monitoring charts by that attribute to compare model performance over time. From **Monitoring** in the UI sidebar, click **Group by** in the top left corner, select **Metadata** from the dropdown, then select `llm`. The charts update to show results grouped by that attribute. For more on grouping and custom charts, refer to [Dashboards](/langsmith/dashboards).

### Drilldown

When a monitoring chart shows something unexpected, click a data point to freeze the tooltip, then click the metric name (for example, **Input**) to jump to the filtered runs table for that time window. For more on searching and filtering runs, refer to [Filter traces](/langsmith/filter-traces-in-application).

<img className="block dark:hidden" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/drilldown-monitoring-light.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=d3e8433d168cfdd019822b93d05f4420" alt="LangSmith UI showing the monitoring page with a specific point on the Input Tokens chart highlighted." width="2838" height="814" data-path="langsmith/images/drilldown-monitoring-light.png" />

<img className="hidden dark:block" src="https://mintcdn.com/langchain-5e9cc07a/EKYgNtnIIDPnseTv/langsmith/images/drilldown-monitoring-dark.png?fit=max&auto=format&n=EKYgNtnIIDPnseTv&q=85&s=a011006d13972bdf3dcbaf5326fc5ace" alt="LangSmith UI showing the monitoring page with a specific point on the Input Tokens chart highlighted." width="2826" height="824" data-path="langsmith/images/drilldown-monitoring-dark.png" />

## Conclusion

In this tutorial, you added LangSmith observability to an application across its full development lifecycle. The same tracing setup that helps you iterate quickly during prototyping will continue to provide value in production. You'll have visibility into individual traces and aggregate performance trends.

For more, see:

* [Observability concepts](/langsmith/observability-concepts): terminology and core ideas.
* [Tracing integrations](/langsmith/integrations): LangChain, LangGraph, Anthropic, and other providers.
* [Automations](/langsmith/rules): rules and online evaluations that run automatically on your traces.

***

<div className="source-links">
  <Callout icon="terminal-2">
    [Connect these docs](/use-these-docs) to Claude, VSCode, and more via MCP for real-time answers.
  </Callout>

  <Callout icon="edit">
    [Edit this page on GitHub](https://github.com/langchain-ai/docs/edit/main/src/langsmith/observability-llm-tutorial.mdx) or [file an issue](https://github.com/langchain-ai/docs/issues/new/choose).
  </Callout>
</div>
