import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import { AVISO } from "./estilo";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      containerAriaLabel="Avisos"
      // No alto, no meio: embaixo à direita moram o botão da assistente e o guia em vídeo.
      position="top-center"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast: AVISO,
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
