// NODE_PATH=<directory containing react-native-web, react-dom and playwright-core> tsx tests/native-browser.ts
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { build } from "esbuild";

const host = `
export {ScrollView} from "react-native"
export const Icon = () => null
export const Modal = () => null
export const useRpc = () => async () => ({current:true,card:{id:'test'}})
export const defineTranslations = x => x
export const useTranslation = () => ({t:key=>key, locale:'zh-CN'})
export const Markdown = () => null
export const copyText = () => {}, openExternalUrl = () => {}, HtmlFrame = () => null
`;
const entry = `
import { createRoot } from 'react-dom/client'
import { NativeReply } from './client/native/reply'
import { transformReply } from './client/references'
import { UITheme, appearance } from './client/ui/theme'
import { Text } from './client/ui/text'
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogCancel } from './client/ui/alert-dialog'
import { Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem } from './client/ui/menubar'
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem } from './client/ui/context-menu'
import { Popover, PopoverTrigger, PopoverContent } from './client/ui/popover'
import { Tooltip, TooltipTrigger, TooltipContent } from './client/ui/tooltip'
import { HoverCard, HoverCardTrigger, HoverCardContent } from './client/ui/hover-card'
import { Dialog, DialogTrigger, DialogContent, DialogClose } from './client/ui/dialog'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './client/ui/dropdown-menu'
const colors = {foreground:'#151515',foregroundMuted:'#585858',accent:'#01567b',accentForeground:'#fff',
  surface0:'#fff',surface1:'#f0f0f0',surface2:'#e8e8e8',border:'#d6d6d6'}
const root = createRoot(document.getElementById('app'))
window.markdown = (source,phase) => {
  const item = transformReply(source,phase,"jsx").items[0]
  root.render(<NativeReply item={item} host={{id:'test'}} agentId="test" theme={{colors}} layout={{compact:true}}/>)
}
window.form = rows => {
  const source = rows.map(row=>JSON.stringify(row)).join('\\n')
  const data = {messageId:"one", streaming:false, parts:[{kind:"ui",data:{source,pending:false}}]}
  root.render(<NativeReply item={{data}} host={{id:'test'}} agentId="test" theme={{colors}} layout={{compact:true}}/>)
}
window.overlays = () => root.render(<UITheme.Provider value={appearance({colors},'',key=>key)}>
 <Dialog>
  <DialogTrigger><Text>Open dialog</Text></DialogTrigger>
  <DialogContent><DialogClose><Text>Close dialog</Text></DialogClose></DialogContent>
 </Dialog>
 <DropdownMenu>
  <DropdownMenuTrigger><Text>Open menu</Text></DropdownMenuTrigger>
  <DropdownMenuContent><DropdownMenuItem><Text>Choose</Text></DropdownMenuItem></DropdownMenuContent>
 </DropdownMenu>
 <AlertDialog>
  <AlertDialogTrigger><Text>Confirm</Text></AlertDialogTrigger>
  <AlertDialogContent><AlertDialogCancel><Text>Cancel</Text></AlertDialogCancel></AlertDialogContent>
 </AlertDialog>
 <Menubar><MenubarMenu value="file">
   <MenubarTrigger><Text>File</Text></MenubarTrigger>
   <MenubarContent><MenubarItem><Text>Save</Text></MenubarItem></MenubarContent>
 </MenubarMenu></Menubar>
 <ContextMenu>
  <ContextMenuTrigger><Text>Hold</Text></ContextMenuTrigger>
  <ContextMenuContent><ContextMenuItem><Text>Copy</Text></ContextMenuItem></ContextMenuContent>
 </ContextMenu>
 {[ [Popover,PopoverTrigger,PopoverContent], [Tooltip,TooltipTrigger,TooltipContent], [HoverCard,HoverCardTrigger,HoverCardContent] ].map(([Root,Trigger,Content],i)=>
  <Root key={i}><Trigger><Text>Show {i}</Text></Trigger><Content><Text>Details {i}</Text></Content></Root>)}
</UITheme.Provider>)
`;

async function main() {
  const { chromium } = require("playwright-core");
  const reactDom = dirname(require.resolve("react-dom/package.json"));
  const result = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
    jsx: "automatic",
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"', __DEV__: "false" },
    alias: {
      "react-native": dirname(require.resolve("react-native-web/package.json")),
      react: dirname(require.resolve("react/package.json", { paths: [reactDom] })),
      "react-dom": reactDom,
    },
    plugins: [
      {
        name: "paseo",
        setup(b) {
          b.onResolve({ filter: /^@getpaseo\/plugin\/client/ }, () => ({ path: "sdk", namespace: "host" }));
          b.onLoad({ filter: /.*/, namespace: "host" }, () => ({
            contents: host,
            loader: "tsx",
            resolveDir: resolve("."),
          }));
        },
      },
    ],
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 880 }, offline: true });
    page.setDefaultTimeout(4000);
    const errors: Error[] = [];
    page.on("pageerror", (error: Error) => errors.push(error));
    await page.setContent('<div id="app"></div>');
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.evaluate(
      "window.form(" +
        JSON.stringify([
          { type: "tabs", id: "cycle", label: "结算周期", options: ["按月", "按年"] },
          { type: "select", id: "region", label: "服务区域", options: ["上海", "杭州"] },
          { type: "radio", id: "tier", label: "套餐", options: ["标准版", "专业版"] },
          { type: "chips", id: "support", label: "支持方式", options: ["在线", "电话"] },
          { type: "switch", id: "auto", label: "自动续费" },
          { type: "checkbox", id: "notice", label: "接收账单提醒" },
          { type: "textarea", id: "note", label: "备注" },
          { type: "button", label: "清空", target: "note", value: "" },
          { type: "progress", label: "进度", value: "{{auto*50+notice*50}}" },
          {
            type: "accordion",
            label: "摘要",
            items: ["{{cycle}} · {{region}} · {{tier}} · {{support}}", "{{note}}"],
          },
          { type: "reset", label: "重置" },
        ]) +
        ")"
    );
    const role = (role: string, name: string) => page.getByRole(role, { name, exact: true });
    await role("tab", "按年").click();
    await role("combobox", "服务区域").click();
    await role("option", "杭州").click();
    await role("radio", "专业版").click();
    await role("radio", "电话").click();
    await role("switch", "自动续费").click();
    await role("checkbox", "接收账单提醒").click();
    await page.getByLabel("备注").fill("Atlas");
    await role("button", "清空").click();
    assert.equal(await page.getByLabel("备注").inputValue(), "");
    await page.getByText("摘要").click();
    await page.getByText("按年 · 杭州 · 专业版 · 电话").waitFor();
    assert.equal(await page.getByRole("progressbar").getAttribute("aria-valuenow"), "100");
    assert.equal(await page.evaluate("document.body.scrollWidth"), 320);
    await role("button", "重置").click();
    await page.getByText("按月 · 上海 · 标准版 · 在线").waitFor();
    assert.equal(await page.getByRole("progressbar").getAttribute("aria-valuenow"), "0");
    const draw = (source: string, phase = "streaming") =>
      page.evaluate("window.markdown(" + JSON.stringify(source) + "," + JSON.stringify(phase) + ")");
    const start =
      '```chathtml\nconst [n,set]=useValue("guests",4)\nreturn <Stack><Slider label="Guests" min={1} max={12} value={n} onChange={set}/>';
    await draw(start + '<Metric label="Part');
    await role("button", "increase").click();
    const first = start + '<Metric label="People" value={n}/></Stack>\n```';
    await draw(first);
    await page.getByText("5", { exact: true }).first().waitFor();
    const second =
      first +
      '\n\n```chathtml\nconst [n,set]=useValue("guests",4)\nconst [team,edit]=useState("")\nreturn <Stack><Input label="Team" value={team} onChange={edit}/><Row><Button onClick={()=>set(n+1)}>Add</Button><Button onClick={()=>edit("")}>Clear</Button></Row><Text>{team}: {n*2} slices</Text></Stack>\n```';
    await draw(second, "complete");
    await page.getByLabel("Team").fill("Atlas");
    await page.getByText("Atlas: 10 slices").waitFor();
    await role("button", "Add").click();
    await page.getByText("Atlas: 12 slices").waitFor();
    await role("button", "Clear").click();
    assert.equal(await page.getByLabel("Team").inputValue(), "");
    console.log("Streaming Markdown JSX, shared slider, local input and button passed");
    await page.evaluate("window.overlays()");
    for (const [open, close] of [
      ["Open dialog", "Close dialog"],
      ["Open menu", "Choose"],
      ["Confirm", "Cancel"],
      ["File", "Save"],
    ]) {
      await page.getByText(open).click();
      await page.getByText(close).click();
      await page.getByText(close).waitFor({ state: "detached" });
    }
    await page.getByText("Hold").click({ delay: 750 });
    await page.getByText("Copy").click();
    await page.getByText("Copy").waitFor({ state: "detached" });
    for (let i = 0; i < 3; i++) {
      await page.getByText("Show " + i).click();
      const content = page.getByText("Details " + i);
      await content.waitFor();
      await page.mouse.click(300, 820);
      await content.waitFor({ state: "detached" });
    }
    assert.deepEqual(errors, []);
    console.log("320px form, local button, reset, dialogs, menus, popover, tooltip and hover card passed");
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
