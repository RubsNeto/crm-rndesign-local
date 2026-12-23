/**
 * As classes que dão a aparência das peças do shadcn que mudam de uma marca para a outra. O que
 * cada peça faz fica no componente dela; aqui fica só o desenho. A edição do Subido traz o próprio
 * arquivo, com as mesmas chaves.
 */

export const BOTAO = {
  base: "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  variantes: {
    default: "bg-primary text-primary-foreground hover:bg-primary/90",
    destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
    outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
    secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
    ghost: "hover:bg-accent hover:text-accent-foreground",
    link: "text-primary underline-offset-4 hover:underline",
  },
  tamanhos: {
    default: "h-10 px-4 py-2",
    sm: "h-9 rounded-md px-3",
    lg: "h-11 rounded-md px-8",
    icon: "h-10 w-10",
  },
};

export const SELO = {
  base: "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  // Selo não é botão: nada muda com o mouse em cima (o hover mudava a cor do status).
  variantes: {
    default: "border-transparent bg-primary text-primary-foreground",
    secondary: "border-transparent bg-secondary text-secondary-foreground",
    destructive: "border-transparent bg-destructive text-destructive-foreground",
    outline: "text-foreground",
  },
};

export const CAMPO =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

export const AREA_DE_TEXTO =
  "flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export const ESCOLHA = {
  gatilho:
    "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors placeholder:text-muted-foreground enabled:hover:border-[color:var(--via-borda-campo)] enabled:hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
  item: "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 focus:bg-accent focus:text-accent-foreground",
  /** O check do item escolhido. */
  marca: "absolute left-2 flex h-3.5 w-3.5 items-center justify-center",
};

/**
 * O botão que faz papel de campo e abre uma busca (o CampoDeVinculo). O hover do outline escurece
 * o fundo e apagava o texto de espera (no celular o hover fica preso depois do toque): aqui o
 * fundo não muda.
 */
export const CAMPO_QUE_ABRE = "w-full justify-between font-normal hover:bg-background hover:text-foreground";

export const ABAS = {
  trilho:
    "inline-flex h-10 max-w-full items-center justify-start overflow-x-auto overflow-y-hidden rounded-md border border-border bg-background p-1 text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
  aba: "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all data-[state=inactive]:hover:bg-accent data-[state=inactive]:hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
};

/** O aviso que aparece no alto da tela (o toast). */
export const AVISO =
  "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg";

export const ESQUELETO = "animate-pulse rounded-md bg-muted";
