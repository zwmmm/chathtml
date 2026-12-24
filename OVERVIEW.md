# ChatHTML

Change a date range, compare plans or fill out a form inside a Paseo reply. You can use a control as soon as it appears. A chart that arrives later in the same reply can use the value you already selected.

## Getting started

Start a new conversation with a tool-capable agent. Try asking it to compare two monthly plans with a team-size slider and a cost chart. The agent loads the component guide on demand. Paseo renders the controls alongside the answer. For custom drawings or browser prototypes, the agent can also register a self-contained HTML preview.

Requires Paseo daemon 0.21.3 or later and app 0.20.0 or later. Git installation uses Git, Node.js and npm on the daemon host to install locked production dependencies. ChatHTML needs no separate account or API key.

## Data and permissions

- The daemon stores cards and their state under `$PASEO_HOME/chathtml`. Native controls save values for that reply. Moving a slider does not send a message.
- A follow-up button shows a draft for confirmation before sending it to the same conversation. An HTML preview can expose selected state to the agent through `chathtml_get_state`. Prompts and tool results can reach your agent provider. Do not enter secrets.
- HTML previews require a client with HTML frame support. Opening an external link from a preview requires confirmation.
