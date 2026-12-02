/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  useEffect, useRef, useMemo, useCallback, useState,
} from 'react';
import * as d3 from 'd3';
import {
  Stack, Space, Text, Container,
} from '@mantine/core';
import { ScalesProvider, useScales } from './chartComponents/ScalesContext';
import Block5Slider from './chartComponents/Block5Slider';
import { StimulusParams } from '../../../store/types';
import ClickMarker from './chartComponents/ClickMarker';
import GuideLines from './chartComponents/Guidelines';

const chartSettings = {
  margin: {
    top: 15,
    right: 15,
    bottom: 40,
    left: 50,
  },
  height: 450,
  width: 600,
};

function bounds(element: Element) {
  const {
    x, y, width, height,
  } = element.getBoundingClientRect();
  return {
    x, y, width, height,
  };
}

interface Block5Props {
  setAnswer: (answer: {status: boolean; answers: Record<string, any> }) => void,
  axisLabels?: {
    x?: string;
    y?: string;
  }
  children?: React.ReactNode;
  isTraining?: boolean;
  point?: { x: number; y: number };
}

function Block5Visualization({
  setAnswer,
  axisLabels,
  children,
  isTraining = false,
  point,
}: Block5Props) {
  // Use the scales from context
  const {
    xScale, yScale, width, height, margin,
  } = useScales();
  const plotRef = useRef<SVGRectElement>(null);
  const [gazeGeometry, setGazeGeometry] = useState('');
  // Refs for axes
  const xAxisRef = useRef<SVGGElement>(null);
  const yAxisRef = useRef<SVGGElement>(null);
  // Initialize slider values as null (no selection)
  const [xSliderValue, setXSliderValue] = useState<number | null>(null);
  const [ySliderValue, setYSliderValue] = useState<number | null>(null);
  const [xHasInteracted, setXHasInteracted] = useState<boolean>(false);
  const [yHasInteracted, setYHasInteracted] = useState<boolean>(false);

  // Draw D3 axes
  useEffect(() => {
    if (xAxisRef.current) {
      d3.select(xAxisRef.current)
        .call(d3.axisBottom(xScale))
        .attr('transform', `translate(0,${height - margin.bottom})`)
        .selectAll('text') // Select all text elements (tick labels)
        .style('font-size', '12px') // Set the font size (adjust value as needed);
        .style('stroke-width', '2px');
    }
    if (yAxisRef.current) {
      d3.select(yAxisRef.current)
        .call(d3.axisLeft(yScale))
        .attr('transform', `translate(${margin.left},0)`)
        .selectAll('text')
        .style('font-size', '12px')
        .style('stroke-width', '2px');
    }
  }, [xScale, yScale, margin, height]);

  // Record geometry after the first paint opportunity and when the viewport moves.
  useEffect(() => {
    let chartReadyEpochMs: number | undefined;
    let previousGeometry = '';
    const frames: Array<{ epochMs: number; geometry: ReturnType<typeof readGeometry> }> = [];

    function readGeometry() {
      const plot = plotRef.current;
      const xAxis = xAxisRef.current;
      const yAxis = yAxisRef.current;
      const target = plot?.ownerSVGElement?.querySelector('[data-source="ClickMarker"]');
      if (!plot || !xAxis || !yAxis || !target) return null;

      const targetBounds = bounds(target);
      return {
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio,
          screenWidth: window.screen.width,
          screenHeight: window.screen.height,
        },
        plot: bounds(plot),
        target: {
          ...targetBounds,
          centerX: targetBounds.x + targetBounds.width / 2,
          centerY: targetBounds.y + targetBounds.height / 2,
        },
        xAxis: bounds(xAxis),
        yAxis: bounds(yAxis),
      };
    }

    function captureGeometry() {
      const geometry = readGeometry();
      if (!geometry) return;
      const serialized = JSON.stringify(geometry);
      if (serialized === previousGeometry) return;

      const epochMs = performance.timeOrigin + performance.now();
      chartReadyEpochMs ??= epochMs;
      previousGeometry = serialized;
      frames.push({ epochMs, geometry });
      setGazeGeometry(JSON.stringify({
        chartReadyEpochMs,
        coordinateSpace: 'viewport-css-pixels',
        frames,
      }));
    }

    let readyFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      readyFrame = requestAnimationFrame(() => {
        captureGeometry();
        window.addEventListener('scroll', captureGeometry, true);
        window.addEventListener('resize', captureGeometry);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(readyFrame);
      window.removeEventListener('scroll', captureGeometry, true);
      window.removeEventListener('resize', captureGeometry);
    };
  }, []);

  // Set initial answer state with status=false (important for framework to track answers)
  useEffect(() => {
    setAnswer({
      status: false,
      answers: {
        'slider-x': null,
        'slider-y': null,
        'location-x': null,
        'location-y': null,
      },
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update answer whenever both sliders have values
  useEffect(() => {
    if (xHasInteracted && yHasInteracted && xSliderValue !== null && ySliderValue !== null) {
      setAnswer({
        status: true,
        answers: {
          'slider-x': xSliderValue,
          ...(gazeGeometry && { 'gaze-geometry': gazeGeometry }),
          'slider-y': ySliderValue,
          'px-slider-x': xScale(xSliderValue),
          'px-slider-y': yScale(ySliderValue),
          ...(point !== undefined && {
            'px-location-x': xScale(point.x),
            'px-location-y': yScale(point.y),
          }),
        },
      });
    }
  }, [xSliderValue, ySliderValue, xHasInteracted, yHasInteracted, xScale, yScale, point, setAnswer, gazeGeometry]);

  const handleXSliderChange = useCallback((value: number) => {
    if (!xHasInteracted) {
      setXHasInteracted(true);
    }
    setXSliderValue(value);
  }, [xHasInteracted]);

  const handleYSliderChange = useCallback((value: number) => {
    if (!yHasInteracted) {
      setYHasInteracted(true);
    }
    setYSliderValue(value);
  }, [yHasInteracted]);

  // Simplified commit handlers
  const handleXSliderCommit = useCallback((value: number) => {
    setXSliderValue(value);
  }, []);

  const handleYSliderCommit = useCallback((value: number) => {
    setYSliderValue(value);
  }, []);

  // Memoize Axis labels
  const axisElements = useMemo(() => {
    if (!axisLabels) return null;
    return (
      <>
        {axisLabels.x && (
          <text x={width / 2} y={height - 5} textAnchor="middle" style={{ fontSize: '12px', fill: '#666' }}>
            {axisLabels.x}
          </text>
        )}
        {axisLabels.y && (
          <text x={-height / 2} y={15} textAnchor="middle" transform="rotate(-90)" style={{ fontSize: '12px', fill: '#666' }}>
            {axisLabels.y}
          </text>
        )}
      </>
    );
  }, [axisLabels, width, height]);

  // Calculate guidelines based on slider value
  const guidelines = useMemo(() => {
    if (!isTraining) return null;

    return {
      x: xSliderValue,
      y: ySliderValue,
      tangentLine: null,
    };
  }, [isTraining, xSliderValue, ySliderValue]);

  return (
    <>
      <div style={{ width: width - margin.left - margin.right, marginLeft: (-2) * margin.left }}>
        {/* X Slider */}
        <Text size="md"> X Slider </Text>
        <Block5Slider
          min={-5}
          max={5}
          value={xSliderValue ?? 0}
          onChange={handleXSliderChange}
          onChangeEnd={handleXSliderCommit}
        />
        {/* Y Slider */}
        <Text size="md"> Y Slider </Text>
        <Block5Slider
          min={0}
          max={10}
          value={ySliderValue ?? 0}
          onChange={handleYSliderChange}
          onChangeEnd={handleYSliderCommit}
        />
      </div>
      <Space />
      <svg
        width={width}
        height={height}
      >
        <rect
          ref={plotRef}
          x={margin.left}
          y={margin.top}
          width={width - margin.left - margin.right}
          height={height - margin.top - margin.bottom}
          fill="none"
          pointerEvents="none"
        />
        <g ref={xAxisRef} />
        <g ref={yAxisRef} />
        {axisElements}
        {/* Dot on the x-axis - only display after user interaction */}
        {xSliderValue !== null && xHasInteracted && (
          <circle
            cx={xScale(xSliderValue)}
            cy={yScale(0)}
            r={5}
            fill="blue"
            fillOpacity={0.6}
            stroke="white"
            strokeWidth={1.5}
            pointerEvents="none"
          />
        )}
        {/* Dot on the y-axis - only display after user interaction */}
        {ySliderValue !== null && yHasInteracted && (
          <circle
            cx={xScale(-5)}
            cy={yScale(ySliderValue)}
            r={5}
            fill="green"
            stroke="white"
            strokeWidth={1.5}
            fillOpacity={0.6}
            pointerEvents="none"
          />
        )}
        {/* guidelines */}
        {isTraining && guidelines && (
          <GuideLines
            xValue={guidelines.x}
            yValue={guidelines.y}
            tangentLine={guidelines.tangentLine}
          />
        )}
        {children}
      </svg>
    </>
  );
}

export default function Block5({ parameters, setAnswer }: StimulusParams<any>) {
  const {
    training, x: configX, y: configY, minDistFromAxis = 0.5,
  } = parameters as any;
  const isTraining = training || false;

  // Use fixed coordinates from config if provided (e.g. training), otherwise randomize.
  // minDistFromAxis keeps the point at least that many units from the y-axis (x=-5) and x-axis (y=0).
  const point = useMemo(() => {
    if (configX !== undefined && configY !== undefined) {
      return { x: configX, y: configY };
    }
    // x: sample from [-5 + minDistFromAxis, 5]
    const x = Math.round((Math.random() * (10 - minDistFromAxis) + (-5 + minDistFromAxis)) * 100) / 100;
    // y: sample from [minDistFromAxis, 10]
    const y = Math.round((Math.random() * (10 - minDistFromAxis) + minDistFromAxis) * 100) / 100;
    return { x, y };
  }, [configX, configY, minDistFromAxis]);

  // Wrap the original setAnswer to include the random point location
  const handleSetAnswer = useCallback((answerData: {status: boolean; answers: Record<string, any> }) => {
    setAnswer({
      status: answerData.status,
      answers: {
        ...answerData.answers,
        'location-x': point.x, // true answer — must match config-r.json
        'location-y': point.y, // true answer — must match config-r.json
      },
    });
  }, [point, setAnswer]);

  return (
    <Container p="md">
      <Stack>
        {/* X axis slider */}
        <ScalesProvider
          width={chartSettings.width}
          height={chartSettings.height}
          margin={chartSettings.margin}
          xDomain={[-5, 5]}
          yDomain={[0, 10]}
        >
          <Block5Visualization
            setAnswer={handleSetAnswer}
            axisLabels={{ x: 'X Axis', y: 'Y Axis' }}
            isTraining={isTraining}
            point={point}
          >
            <ClickMarker point={point} />
          </Block5Visualization>
        </ScalesProvider>
      </Stack>
    </Container>
  );
}
