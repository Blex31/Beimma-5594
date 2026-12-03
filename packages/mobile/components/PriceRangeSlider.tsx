import { useState, useRef } from "react";
import { View, Text, PanResponder, TouchableOpacity } from "react-native";

interface PriceRangeSliderProps {
  minLimit: number;
  maxLimit: number;
  minValue: number;
  maxValue: number;
  step?: number;
  onChange: (nextMin: number, nextMax: number) => void;
}

export function PriceRangeSlider({
  minLimit,
  maxLimit,
  minValue,
  maxValue,
  step = 10,
  onChange,
}: PriceRangeSliderProps) {
  const [trackWidth, setTrackWidth] = useState(260);
  const startMinRef = useRef(minValue);
  const startMaxRef = useRef(maxValue);

  const range = Math.max(1, maxLimit - minLimit);
  const snap = (val: number) => Math.round(val / step) * step;

  const minRatio = Math.min(1, Math.max(0, (minValue - minLimit) / range));
  const maxRatio = Math.min(1, Math.max(0, (maxValue - minLimit) / range));

  const minResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      startMinRef.current = minValue;
    },
    onPanResponderMove: (_, gestureState) => {
      if (trackWidth <= 0) return;
      const deltaValue = (gestureState.dx / trackWidth) * range;
      const nextMin = snap(
        Math.min(maxValue - step, Math.max(minLimit, startMinRef.current + deltaValue))
      );
      onChange(nextMin, maxValue);
    },
  });

  const maxResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      startMaxRef.current = maxValue;
    },
    onPanResponderMove: (_, gestureState) => {
      if (trackWidth <= 0) return;
      const deltaValue = (gestureState.dx / trackWidth) * range;
      const nextMax = snap(
        Math.max(minValue + step, Math.min(maxLimit, startMaxRef.current + deltaValue))
      );
      onChange(minValue, nextMax);
    },
  });

  return (
    <View>
      <View
        onLayout={(e) => setTrackWidth(Math.max(120, e.nativeEvent.layout.width))}
        style={{ height: 34, justifyContent: "center", position: "relative", marginHorizontal: 10 }}
      >
        {/* Background track */}
        <View
          style={{
            height: 6,
            borderRadius: 3,
            backgroundColor: "#e5e7eb",
            width: "100%",
          }}
        />
        {/* Active range bar */}
        <View
          style={{
            position: "absolute",
            height: 6,
            borderRadius: 3,
            backgroundColor: "#38A3A5",
            left: `${minRatio * 100}%`,
            width: `${Math.max(0, (maxRatio - minRatio) * 100)}%`,
          }}
        />
        {/* Min thumb */}
        <View
          {...minResponder.panHandlers}
          style={{
            position: "absolute",
            left: `${minRatio * 100}%`,
            marginLeft: -12,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: "#38A3A5",
            borderWidth: 3,
            borderColor: "white",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.25,
            shadowRadius: 3,
            elevation: 4,
          }}
        />
        {/* Max thumb */}
        <View
          {...maxResponder.panHandlers}
          style={{
            position: "absolute",
            left: `${maxRatio * 100}%`,
            marginLeft: -12,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: "#38A3A5",
            borderWidth: 3,
            borderColor: "white",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.25,
            shadowRadius: 3,
            elevation: 4,
          }}
        />
      </View>

      {/* Accessible quick steppers */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <TouchableOpacity
            onPress={() => onChange(Math.max(minLimit, minValue - 25), maxValue)}
            style={{ backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#374151" }}>-</Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 11, color: "#4b5563", fontWeight: "600" }}>Min: KES {minValue}</Text>
          <TouchableOpacity
            onPress={() => onChange(Math.min(maxValue - step, minValue + 25), maxValue)}
            style={{ backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#374151" }}>+</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <TouchableOpacity
            onPress={() => onChange(minValue, Math.max(minValue + step, maxValue - 25))}
            style={{ backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#374151" }}>-</Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 11, color: "#4b5563", fontWeight: "600" }}>Max: KES {maxValue}</Text>
          <TouchableOpacity
            onPress={() => onChange(minValue, Math.min(maxLimit, maxValue + 25))}
            style={{ backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#374151" }}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
