import { ConnectButton, useActiveAccount, lightTheme } from "thirdweb/react";
import { client } from "./thirdwebClient";
import { ethereum, avalanche } from "thirdweb/chains";

export default function WalletButton() {
  const account = useActiveAccount();
  const customTheme = lightTheme({
    colors: {
      modalBg: "white",
      primaryButtonBg: "#F77A00",
      accentText: "orange",
    },
  });

  return (
    <div>
      <ConnectButton
        client={client}
        theme={customTheme}
        chains={[avalanche, ethereum]}
        connectButton={{
          className:
            "!bg-linear-to-r !h-12 !from-orange-500 !to-red-600 !rounded-3xl !border-none hover:!opacity-90 transition-opacity",
        }}
        detailsButton={{
          className: "!rounded-3xl !border-gray-200 shadow-sm",
        }}
      />
    </div>
  );
}
