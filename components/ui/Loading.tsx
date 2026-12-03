import React from "react";
import { Text, View } from "react-native";
import { LoadingDots } from "./LoadingDots";
import { COLORS } from "../../constants/Colors";
import { FONT } from "../../constants/Typography";

interface LoadingProps {
  size?: "small" | "large";
  color?: string;
  text?: string;
  fullScreen?: boolean;
}

export const Loading: React.FC<LoadingProps> = ({
  size = "large",
  color = COLORS.accent,
  text,
  fullScreen = false,
}) => {
  const containerStyle = fullScreen
    ? {
        flex: 1,
        justifyContent: "center" as const,
        alignItems: "center" as const,
        backgroundColor: COLORS.background,
      }
    : {
        justifyContent: "center" as const,
        alignItems: "center" as const,
        padding: 20,
      };

  return (
    <View style={containerStyle}>
      <LoadingDots size={size === "small" ? 5 : 7} color={color} />
      {text && (
        <Text
          style={{
            marginTop: 12,
            fontSize: 16,
            fontFamily: FONT.sansRegular,
            color: COLORS.textSecondary,
            textAlign: "center",
          }}
        >
          {text}
        </Text>
      )}
    </View>
  );
};
