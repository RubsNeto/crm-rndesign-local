import simbolo from "@/rn/assets/brand/rn-icon.png";

export function Marca({
  className,
  testId = "marca",
}: {
  className?: string;
  testId?: string;
  produto?: string;
}) {
  return (
    <span className={`rn-assinatura ${className ?? ""}`} data-testid={testId}>
      <img alt="RN Design" src={simbolo} width={32} height={32} />
      Flow CRM
    </span>
  );
}
